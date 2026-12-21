"use client";

import { useCallback, useEffect, useState } from "react";

type Row = { id: string; seconds: number; chunks: number; mt: number };
type Data = {
  db: boolean;
  limit: number;
  defaultLimit: number;
  engine: "local" | "cloud";
  defaultEngine: "local" | "cloud";
  today: Row;
  total: Row;
  days: Row[];
  months: Row[];
  price: { asrPerSecond: number; mt: number };
  models: { asr: string; mt: string };
  credit: { balance: number; used: number } | null;
  fx: { rate: number; source: string };
};
type Lang = "en" | "ja";
type Msg = "" | "wrong" | "slow" | "off" | "storage";
type Tab = "overview" | "history";

const T = {
  en: {
    lang: "日本語",
    password: "Password",
    open: "Open",
    reload: "Reload",
    lock: "Log out",
    title: "Admin",
    msg: {
      wrong: "Wrong password.",
      slow: "Too many tries. Wait an hour.",
      off: "Admin is off (ADMIN_PASSWORD not set).",
      storage: "Storage error.",
    },
    tabs: { overview: "Overview", history: "History" },
    credit: "AI Gateway credit",
    left: "left",
    usedTotal: "used in total",
    unread: "could not be read",
    today: "Today",
    allTime: "All time",
    listened: "listened",
    of: "of",
    remaining: (s: string) => `${s} left today`,
    lines: (n: number) => `${n} captions translated`,
    estCost: "estimated cost",
    engineHead: "Speech engine",
    engineLocal: "Free · in the browser",
    engineLocalNote: "Whisper tiny / base on the visitor's device. No cost, not counted here.",
    engineCloud: "Paid · whisper-1",
    engineCloudNote: "OpenAI Whisper via AI Gateway. More accurate; uses the daily limit below.",
    engineNote: "Takes effect within about a minute; open pages switch when reloaded.",
    limitHead: "Daily listening limit",
    limitNote: (d: string) => `All visitors together. Resets at 00:00 JST. Default ${d}. Set 0 to stop listening.`,
    minutes: "minutes a day",
    budget: "Daily budget",
    save: "Save",
    saved: "Saved.",
    notSaved: "Could not save.",
    noDb: "Firestore is not set (FIREBASE_PROJECT_ID / FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY), so counts are per server and reset on deploy, and the limit cannot be changed here. Use DAILY_LISTEN_SECONDS instead.",
    costNote: (asr: string, mt: string) =>
      `Estimates at list price: ${asr} $0.0001 per second, ${mt} about $0.0004 per caption. The credit above is the real figure (shared with other projects on this team).`,
    rate: (r: number, src: string) => `Yen at ¥${r.toFixed(1)} per $1 (${src === "fixed" ? "fixed rate" : src}).`,
    byMonth: "By month (tap a month for its days)",
    noHistory: "Nothing yet.",
  },
  ja: {
    lang: "English",
    password: "パスワード",
    open: "開く",
    reload: "再読み込み",
    lock: "ログアウト",
    title: "管理画面",
    msg: {
      wrong: "パスワードが違います。",
      slow: "試行回数が多すぎます。1時間後にもう一度どうぞ。",
      off: "管理画面は無効です(ADMIN_PASSWORD が未設定)。",
      storage: "データベースのエラーです。",
    },
    tabs: { overview: "概要", history: "履歴" },
    credit: "AI Gateway のクレジット",
    left: "残り",
    usedTotal: "累計使用",
    unread: "取得できませんでした",
    today: "今日",
    allTime: "これまでの合計",
    listened: "聞き取り",
    of: "/",
    remaining: (s: string) => `今日の残り ${s}`,
    lines: (n: number) => `翻訳 ${n} 行`,
    estCost: "費用の目安",
    engineHead: "音声認識エンジン",
    engineLocal: "無料 · ブラウザ内",
    engineLocalNote: "見る人の端末で Whisper tiny / base を動かします。費用はかからず、ここでは集計されません。",
    engineCloud: "有料 · whisper-1",
    engineCloudNote: "AI Gateway 経由の OpenAI Whisper。精度が高く、下の1日の上限の対象です。",
    engineNote: "約1分以内に反映されます。開いている画面は再読み込みで切り替わります。",
    limitHead: "1日の聞き取り時間の上限",
    limitNote: (d: string) => `全訪問者の合計です。日本時間0時にリセットされます。既定は${d}。0 にすると聞き取りを止めます。`,
    minutes: "分 / 日",
    budget: "1日の予算",
    save: "保存",
    saved: "保存しました。",
    notSaved: "保存できませんでした。",
    noDb: "Firestore が未設定(FIREBASE_PROJECT_ID / FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY)のため、数値はサーバーごとの概算で、デプロイでリセットされます。上限もここでは変更できません(環境変数 DAILY_LISTEN_SECONDS で設定してください)。",
    costNote: (asr: string, mt: string) =>
      `費用は公開価格による目安です(${asr} 1秒 $0.0001、${mt} 1行 約$0.0004)。実際の金額は上のクレジットで確認できます(同じチームの他の作品と共通)。`,
    rate: (r: number, src: string) => `円換算:1ドル=${r.toFixed(1)}円(${src === "fixed" ? "固定レート" : src})`,
    byMonth: "月別(月を押すと日別が開きます)",
    noHistory: "まだ記録はありません。",
  },
};

/** 3725 → "1h 2m", 59 → "59s" */
const dur = (s: number, lang: Lang) => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = Math.round(s % 60);
  if (lang === "ja") return h ? `${h}時間${m}分` : m ? `${m}分${sec ? `${sec}秒` : ""}` : `${sec}秒`;
  return h ? `${h}h ${m}m` : m ? `${m}m${sec ? ` ${sec}s` : ""}` : `${sec}s`;
};

/**
 * The back room: AI Gateway credit, listening time and estimated cost, and the daily listening limit.
 * The password stays in this tab's memory (gone on reload) and travels only as a request header.
 */
export default function Admin() {
  const [lang, setLang] = useState<Lang>("en");
  const t = T[lang];
  const [key, setKey] = useState("");
  const [draft, setDraft] = useState("");
  const [msg, setMsg] = useState<Msg>("");
  const [data, setData] = useState<Data | null>(null);
  const [minutes, setMinutes] = useState(60);
  const [saved, setSaved] = useState<"" | "ok" | "ng">("");
  const [tab, setTab] = useState<Tab>("overview");

  useEffect(() => {
    try {
      const v = localStorage.getItem("tyfw.lang");
      if (v === "en" || v === "ja") setLang(v);
    } catch {}
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem("tyfw.lang", lang);
    } catch {}
  }, [lang]);

  const load = useCallback(async (k: string) => {
    setMsg("");
    const res = await fetch("/api/admin", { headers: { "x-admin-key": k }, cache: "no-store" });
    if (!res.ok) {
      setMsg(res.status === 401 ? "wrong" : res.status === 429 ? "slow" : res.status === 404 ? "off" : "storage");
      if (res.status === 401 || res.status === 404 || res.status === 429) setKey("");
      return;
    }
    const j = (await res.json()) as Data;
    setData(j);
    setMinutes(Math.round(j.limit / 60));
    setKey(k);
  }, []);

  async function setEngine(engine: "local" | "cloud") {
    setSaved("");
    const res = await fetch("/api/admin", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-admin-key": key },
      body: JSON.stringify({ engine }),
    });
    setSaved(res.ok ? "ok" : "ng");
    if (res.ok) load(key);
  }

  async function saveLimit() {
    setSaved("");
    const res = await fetch("/api/admin", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-admin-key": key },
      body: JSON.stringify({ seconds: minutes * 60 }),
    });
    setSaved(res.ok ? "ok" : "ng");
    if (res.ok) load(key);
  }

  const langBtn = (
    <button type="button" onClick={() => setLang(lang === "en" ? "ja" : "en")} lang={lang === "en" ? "ja" : "en"}>
      {t.lang}
    </button>
  );

  if (!key || !data)
    return (
      <div className="admin">
        <header className="adminTop">
          <span>Admin</span>
          <nav>{langBtn}</nav>
        </header>
        <form
          className="adminLogin"
          onSubmit={(e) => {
            e.preventDefault();
            if (draft) load(draft);
          }}
        >
          <label>
            {t.password}
            <input type="password" autoComplete="current-password" value={draft} onChange={(e) => setDraft(e.target.value)} autoFocus />
          </label>
          <button className="adminBtn primary" type="submit">
            {t.open}
          </button>
          {msg && <p className="adminErr">{t.msg[msg as Exclude<Msg, "">]}</p>}
        </form>
      </div>
    );

  const fx = data.fx;
  const money = (usd: number) => {
    if (!Number.isFinite(usd)) return "—";
    const yen = usd * fx.rate;
    return `$${usd < 0.1 && usd > 0 ? usd.toFixed(3) : usd.toFixed(2)} / ¥${yen < 10 && yen > 0 ? yen.toFixed(1) : Math.round(yen).toLocaleString()}`;
  };
  const cost = (r: Row) => r.seconds * data.price.asrPerSecond + r.mt * data.price.mt;
  const asrName = data.models.asr.split("/").pop() ?? data.models.asr;
  const mtName = data.models.mt.split("/").pop() ?? data.models.mt;
  const pct = data.limit ? Math.min(100, (data.today.seconds / data.limit) * 100) : 100;

  return (
    <div className="admin">
      <header className="adminTop">
        <span>{t.title}</span>
        <nav>
          {langBtn}
          <button onClick={() => load(key)}>{t.reload}</button>
          <button
            onClick={() => {
              setKey("");
              setData(null);
              setDraft("");
            }}
          >
            {t.lock}
          </button>
        </nav>
      </header>
      {msg && <p className="adminErr">{t.msg[msg as Exclude<Msg, "">]}</p>}

      <nav className="adminTabs" role="tablist">
        {(["overview", "history"] as Tab[]).map((k) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>
            {t.tabs[k]}
          </button>
        ))}
      </nav>

      {!data.db && <p className="adminNote warn">{t.noDb}</p>}

      {tab === "overview" && (
        <>
          <section className="adminCards">
            <div className="adminCard">
              <h2>{t.credit}</h2>
              {data.credit ? (
                <>
                  <p>
                    {t.left} <b>{money(data.credit.balance)}</b>
                  </p>
                  <p>
                    {t.usedTotal} <b>{money(data.credit.used)}</b>
                  </p>
                </>
              ) : (
                <p>{t.unread}</p>
              )}
            </div>
            <div className="adminCard">
              <h2>{t.today}</h2>
              <p>
                {t.listened}{" "}
                <b>
                  {dur(data.today.seconds, lang)} {t.of} {dur(data.limit, lang)}
                </b>
              </p>
              <div className="adminBar" aria-hidden>
                <i style={{ width: `${pct}%` }} />
              </div>
              <p>{t.remaining(dur(Math.max(0, data.limit - data.today.seconds), lang))}</p>
              <p>{t.lines(data.today.mt)}</p>
              <p>
                {t.estCost} <b>≈ {money(cost(data.today))}</b>
              </p>
            </div>
            <div className="adminCard">
              <h2>{t.allTime}</h2>
              <p>
                {t.listened} <b>{dur(data.total.seconds, lang)}</b>
              </p>
              <p>{t.lines(data.total.mt)}</p>
              <p>
                {t.estCost} <b>≈ {money(cost(data.total))}</b>
              </p>
            </div>
          </section>

          <section className="adminLimit">
            <h2>{t.engineHead}</h2>
            <div className="adminEngine" role="radiogroup" aria-label={t.engineHead}>
              {(["local", "cloud"] as const).map((e) => (
                <button
                  key={e}
                  role="radio"
                  aria-checked={data.engine === e}
                  className={data.engine === e ? "on" : ""}
                  disabled={!data.db}
                  onClick={() => data.engine !== e && setEngine(e)}
                >
                  <b>{e === "local" ? t.engineLocal : t.engineCloud}</b>
                  <span>{e === "local" ? t.engineLocalNote : t.engineCloudNote}</span>
                </button>
              ))}
            </div>
            <p className="adminNote">{t.engineNote}</p>
          </section>

          <section className="adminLimit">
            <h2>{t.limitHead}</h2>
            <div className="adminLimitRow">
              <input
                type="number"
                min={0}
                max={1440}
                value={minutes}
                disabled={!data.db}
                aria-label={t.minutes}
                onChange={(e) => setMinutes(Math.max(0, Math.min(1440, Math.round(Number(e.target.value) || 0))))}
              />
              <span>{t.minutes}</span>
              <span className="adminDim">
                {t.budget} ≈ {money(minutes * 60 * data.price.asrPerSecond)}
              </span>
              <button className="adminBtn" onClick={saveLimit} disabled={!data.db}>
                {t.save}
              </button>
            </div>
            {saved && <p className="adminNote">{saved === "ok" ? t.saved : t.notSaved}</p>}
            <p className="adminNote">{t.limitNote(dur(data.defaultLimit, lang))}</p>
            <p className="adminNote">
              {t.costNote(asrName, mtName)} {t.rate(fx.rate, fx.source)}
            </p>
          </section>
        </>
      )}

      {tab === "history" && (
        <section className="adminHistory">
          <h2>{t.byMonth}</h2>
          {data.months.length === 0 && <p className="adminNote">{t.noHistory}</p>}
          {data.months.map((mo, i) => (
            <details key={mo.id} open={i === 0}>
              <summary>
                <span className="hDate">{`${mo.id.slice(0, 4)}-${mo.id.slice(4, 6)}`}</span>
                <span className="hMid">
                  {dur(mo.seconds, lang)} · {t.lines(mo.mt)}
                </span>
                <b>≈ {money(cost(mo))}</b>
              </summary>
              <table>
                <tbody>
                  {data.days
                    .filter((d) => d.id.startsWith(mo.id))
                    .map((d) => (
                      <tr key={d.id}>
                        <th>{`${d.id.slice(4, 6)}/${d.id.slice(6, 8)}`}</th>
                        <td>{dur(d.seconds, lang)}</td>
                        <td>{t.lines(d.mt)}</td>
                        <td>≈ {money(cost(d))}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </details>
          ))}
        </section>
      )}
    </div>
  );
}
