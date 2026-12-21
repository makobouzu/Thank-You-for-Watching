"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DICT, type Lang } from "@/lib/i18n";
import { currentEngine, makeAsr, makeTranslator, type Asr, type AsrLang, type Engine, type Translator } from "@/lib/asr";
import { CHUNK_S, GAIN_MAX, GAIN_MIN, listen, type Listener } from "@/lib/audio";
import { clean, clock, gloss, type Clean } from "@/lib/text";

type Phase = "intro" | "loading" | "live" | "paused" | "error";

interface Caption {
  id: number;
  start: number; // seconds since listening began
  end: number;
  raw: string;
  c: Clean;
  gloss: string | null;
  db: number;
  lang: AsrLang;
}

export default function App() {
  const [lang, setLang] = useState<Lang>("en");
  const [embedded, setEmbedded] = useState(false);
  useEffect(() => {
    try {
      setEmbedded(window.self !== window.top);
    } catch {
      setEmbedded(true);
    }
  }, []);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    // a small embed (a portfolio thumbnail such as 280×360) shows a poster with a link to the full work instead
    if (!embedded) return;
    const fit = () => setCompact(window.innerWidth < 480 || window.innerHeight < 560);
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [embedded]);
  const t = DICT[lang];
  const [phase, setPhase] = useState<Phase>("intro");
  const [pct, setPct] = useState(0);
  const [modelReady, setModelReady] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [gain, setGain] = useState(0); // dB
  const [asrLang, setAsrLang] = useState<AsrLang>("japanese");
  const [caps, setCaps] = useState<Caption[]>([]);
  const [busy, setBusy] = useState(false);
  const [lastMs, setLastMs] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [about, setAbout] = useState(false);

  const asr = useRef<Asr | null>(null);
  const lis = useRef<Listener | null>(null);
  const t0 = useRef(0);
  const offset = useRef(0); // seconds accumulated before the current run
  const mt = useRef<Translator | null>(null);
  const [modelName, setModelName] = useState("whisper");
  const uiLangRef = useRef(lang);
  const tRef = useRef(t);
  tRef.current = t;
  const stopRef = useRef<() => void>(() => {});
  // free in-browser Whisper by default; the paid hosted one when switched on in /admin
  const [engine, setEngine] = useState<Engine>("local");
  const engineP = useRef<Promise<Engine> | null>(null);
  const engineRef = useRef<Engine>("local");
  uiLangRef.current = lang;
  const asrLangRef = useRef(asrLang);
  asrLangRef.current = asrLang;
  const wake = useRef<{ release(): Promise<void> } | null>(null);

  // which engine the site runs (asked once, early, so About shows the right notice)
  useEffect(() => {
    (engineP.current ??= currentEngine()).then((e) => {
      engineRef.current = e;
      setEngine(e);
    });
  }, []);

  // language of the interface
  useEffect(() => {
    try {
      const v = localStorage.getItem("tyfw.lang");
      if (v === "en" || v === "ja") setLang(v);
    } catch {
      /* storage unavailable */
    }
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem("tyfw.lang", lang);
    } catch {
      /* ignore */
    }
  }, [lang]);

  const now = () => offset.current + (performance.now() - t0.current) / 1000;

  const onChunk = useCallback((audio: Float32Array, db: number) => {
    const a = asr.current;
    if (!a || !a.ready || a.busy) return; // drop: never queue up work on a slow device (or before the model is in)
    const end = now();
    const start = Math.max(0, end - CHUNK_S);
    const l = asrLangRef.current;
    setBusy(true);
    a.run(audio, l)
      .then(({ text, ms }) => {
        setLastMs(ms);
        const c = clean(text);
        if (!c.text) return;
        const g = gloss(c);
        let id = 0;
        setCaps((xs) => {
          id = (xs[xs.length - 1]?.id ?? 0) + 1;
          return [...xs, { id, start, end, raw: text, c, gloss: g, db, lang: l }].slice(-500);
        });
        // heard in one language, read in the other: translate it in the background
        const to = l === "japanese" && uiLangRef.current === "en" ? "en" : l === "english" && uiLangRef.current === "ja" ? "ja" : null;
        if (!g && to) {
          mt.current ??= makeTranslator(engineRef.current);
          mt.current.translate(c.text, to).then((tr) => {
            if (tr) setCaps((xs) => xs.map((x) => (x.id === id ? { ...x, gloss: tr } : x)));
          });
        }
      })
      .catch((e: Error) => {
        // today's listening time is used up: stop and say so
        if (e.message === "closed_today") {
          stopRef.current();
          setErr(tRef.current.closedToday);
        }
      })
      .finally(() => setBusy(false));
  }, []);

  const stopListening = useCallback(() => {
    if (lis.current) {
      offset.current = now();
      lis.current.stop();
      lis.current = null;
    }
    wake.current?.release().catch(() => {});
    wake.current = null;
  }, []);
  stopRef.current = stopListening;

  // Start at once with the small model, then move to the larger GPU model in the background where WebGPU exists.
  // (Only for the in-browser engine; the hosted one has nothing to download.)
  const better = useRef<Asr | null>(null);
  const upgrade = useCallback(() => {
    if (better.current || engineRef.current !== "local") return;
    // Phones and tablets stay on the small model: two Whisper models at once can exceed the browser's memory
    // there, and iOS then reloads the page.
    if (isHandheld()) return;
    const b = makeAsr("local", () => {});
    better.current = b;
    b.load("best")
      .then((ok) => {
        if (!ok) return b.dispose();
        const swap = () => {
          const old = asr.current;
          if (old && old.busy) return void setTimeout(swap, 200); // let the running chunk finish
          asr.current = b;
          old?.dispose();
          if (b.info) setModelName(`${b.info.model} · GPU`);
        };
        swap();
      })
      .catch(() => b.dispose());
  }, []);

  const begin = useCallback(async () => {
    setErr(null);
    // the microphone first, while we are still inside the tap (iOS only starts audio from a gesture)
    try {
      stopListening();
      lis.current = await listen(gainRef.current, autoRef.current, onChunk);
      t0.current = performance.now();
    } catch {
      setErr(t.micDenied);
      return;
    }
    // Go live at once; the small model loads while the microphone is already running.
    if (!asr.current) {
      engineRef.current = await (engineP.current ??= currentEngine());
      setEngine(engineRef.current);
      const a = makeAsr(engineRef.current, setPct);
      asr.current = a;
      setPct(0);
      setModelReady(false);
      a.load("fast")
        .then(() => {
          setModelReady(true);
          if (a.info) setModelName(a.info.model);
          upgrade();
        })
        .catch(() => {
          stopListening();
          a.dispose();
          if (asr.current === a) asr.current = null;
          setErr(t.failed);
          setPhase("error");
        });
    }
    t0.current = performance.now();
    setPhase("live");
    try {
      wake.current = (await (navigator as Navigator & { wakeLock?: { request(k: "screen"): Promise<{ release(): Promise<void> }> } }).wakeLock?.request("screen")) ?? null;
    } catch {
      /* wake lock not allowed */
    }
  }, [onChunk, stopListening, t.failed, t.micDenied]);

  // input gain, remembered on this device
  const gainRef = useRef(0);
  useEffect(() => {
    try {
      const g = Number(localStorage.getItem("tyfw.gain"));
      if (Number.isFinite(g) && g >= GAIN_MIN && g <= GAIN_MAX) {
        setGain(g);
        gainRef.current = g;
      }
    } catch {
      /* ignore */
    }
  }, []);
  const [auto, setAuto] = useState(true);
  const autoRef = useRef(true);
  useEffect(() => {
    try {
      if (localStorage.getItem("tyfw.auto") === "0") {
        setAuto(false);
        autoRef.current = false;
      }
    } catch {
      /* ignore */
    }
  }, []);
  const toggleAuto = () => {
    const v = !autoRef.current;
    autoRef.current = v;
    setAuto(v);
    lis.current?.setAuto(v);
    try {
      localStorage.setItem("tyfw.auto", v ? "1" : "0");
    } catch {
      /* ignore */
    }
  };
  const changeGain = (g: number) => {
    setGain(g);
    gainRef.current = g;
    lis.current?.setGain(g);
    try {
      localStorage.setItem("tyfw.gain", String(g));
    } catch {
      /* ignore */
    }
  };

  // kiosk: ?autostart=1 starts listening without a tap, where the browser already allows the microphone
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    if (q.get("autostart")) begin();
    return () => {
      stopListening();
      asr.current?.dispose();
      if (better.current !== asr.current) better.current?.dispose();
      mt.current?.dispose();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // pause in the background to save battery
  useEffect(() => {
    const on = () => {
      if (document.hidden && lis.current) {
        stopListening();
        setPhase("paused");
      }
    };
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, [stopListening]);

  // clock
  useEffect(() => {
    if (phase !== "live") return;
    const id = window.setInterval(() => setElapsed(now()), 500);
    return () => clearInterval(id);
  }, [phase]);

  const last = caps[caps.length - 1];
  const tally = Object.values(
    caps.reduce<Record<string, { text: string; n: number }>>((m, c) => {
      (m[c.c.key] ??= { text: c.c.text, n: 0 }).n++;
      return m;
    }, {}),
  )
    .sort((a, b) => b.n - a.n)
    .slice(0, 3);
  const intro = phase === "intro" || phase === "loading" || (phase === "error" && !asr.current);

  if (compact)
    return (
      <div className="embedPoster">
        <Static />
        <div className="embedCard">
          <h1>Thank You for Watching</h1>
          <p>{t.lead}</p>
          <a className="primary" href="/" target="_blank" rel="noopener">
            {t.openTab}
          </a>
        </div>
      </div>
    );

  return (
    <div className={`app phase-${phase}`}>
      <header className="top">
        <span className="mark">Thank You for Watching</span>
        <nav>
          <button onClick={() => setLang(lang === "en" ? "ja" : "en")} lang={lang === "en" ? "ja" : "en"}>
            {t.langLabel}
          </button>
          <button onClick={() => setAbout(true)}>{t.about}</button>
        </nav>
      </header>

      <main className="main">
        <section className="player" aria-label="Player">
          <div className="screen">
            <div className="caption" aria-live="polite">
              {last ? (
                <span key={last.id} className="cap">
                  <span className="line">
                    {last.c.text}
                    {last.c.loop > 1 && <i> ×{last.c.loop}</i>}
                  </span>
                  {last.gloss && lang === "en" && <small>{last.gloss}</small>}
                </span>
              ) : phase === "live" ? (
                <span className="cap idle">
                  <span className="line">{modelReady ? t.listening : pct && pct < 99 ? t.loading(pct) : t.preparing}</span>
                </span>
              ) : null}
            </div>
          </div>
          <div className="bar">
            <span className={`dot ${phase === "live" ? "on" : ""}`} />
            <span className="liveTxt">{phase === "live" ? t.live : ""}</span>
            <span className="time">{clock(elapsed)}</span>
            <span className="cc">CC</span>
            <span className="busy">{!modelReady && phase === "live" ? (pct && pct < 99 ? `${pct}%` : t.preparing) : busy ? t.thinking : lastMs != null ? t.took((lastMs / 1000).toFixed(1)) : ""}</span>
            <span className="model">{modelName} · {asrLang === "japanese" ? "ja" : "en"}</span>
          </div>
        </section>

        <section className="log" aria-label={t.log}>
          <div className="logHead">
            <span>{t.log}</span>
            {tally.length > 0 && (
              <span className="tally">
                {t.heardMost}:{" "}
                {tally.map((x) => (
                  <b key={x.text}>
                    {x.text} {t.times(x.n)}
                  </b>
                ))}
              </span>
            )}
          </div>
          <ol reversed>
            {caps.length === 0 && <li className="empty">{t.empty}</li>}
            {[...caps].reverse().map((c) => (
              <li key={c.id}>
                <time>{clock(c.start)}</time>
                <span>
                  {c.c.text}
                  {c.c.loop > 1 && <i> ×{c.c.loop}</i>}
                  {c.gloss && lang === "en" && <small>{c.gloss}</small>}
                </span>
                <em>{c.db.toFixed(0)} dB</em>
              </li>
            ))}
          </ol>
        </section>

        <footer className="controls">
          {phase === "live" ? (
            <button
              className="primary"
              onClick={() => {
                stopListening();
                setPhase("paused");
              }}
            >
              {t.stop}
            </button>
          ) : (
            <button className="primary" onClick={() => begin()} disabled={phase === "loading"}>
              {t.resume}
            </button>
          )}
          <div className="input">
            <div className="inputHead">
              <span>{t.micOn}</span>
              <button className={`autoPill ${auto ? "on" : ""}`} role="switch" aria-checked={auto} onClick={toggleAuto}>
                {t.auto}
                <AutoGain src={lis} on={auto && phase === "live"} />
              </button>
            </div>
            <Meter src={lis} on={phase === "live" || phase === "loading"} label={t.level} />
            <label className="gain">
              <span>{t.gain}</span>
              <input
                type="range"
                min={GAIN_MIN}
                max={GAIN_MAX}
                step={1}
                value={gain}
                onChange={(e) => changeGain(Number(e.target.value))}
                aria-valuetext={`${gain} dB`}
                style={{ ["--p" as string]: `${((gain - GAIN_MIN) / (GAIN_MAX - GAIN_MIN)) * 100}%` }}
              />
              <b>{gain > 0 ? `+${gain}` : gain} dB</b>
            </label>
          </div>
          <div className="seg" role="group" aria-label={t.hearingIn}>
            {(["japanese", "english"] as AsrLang[]).map((l) => (
              <button key={l} className={asrLang === l ? "on" : ""} onClick={() => setAsrLang(l)} aria-pressed={asrLang === l}>
                {l === "japanese" ? t.ja : t.en}
              </button>
            ))}
          </div>
          {err && phase !== "error" && <p className="err">{err}</p>}
        </footer>
      </main>

      {intro && (
        <section className="intro">
          <Static />
          <nav className="introNav">
            <button onClick={() => setLang(lang === "en" ? "ja" : "en")} lang={lang === "en" ? "ja" : "en"}>
              {t.langLabel}
            </button>
            <button onClick={() => setAbout(true)}>{t.about}</button>
          </nav>
          <div className="introInner">
            <h1>Thank You for Watching</h1>
            <p className="lead">{t.lead}</p>
            <p className="sub">{t.sub}</p>
            {phase === "loading" ? (
              <>
                <div className="loadBar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                  <span style={{ transform: `scaleX(${pct / 100})` }} />
                  <b>{pct && pct < 99 ? t.loading(pct) : t.preparing}</b>
                </div>
                <div className="introMeter">
                  <Meter src={lis} on label={t.micOn} />
                </div>
              </>
            ) : (
              <div className="starts">
                {embedded ? (
                  // Inside an <iframe> (e.g. a portfolio page) the microphone and the multi-threaded model are not
                  // available, so the work opens full size in its own tab.
                  <a className="primary" href="/" target="_blank" rel="noopener">
                    {t.openTab}
                  </a>
                ) : (
                  <button className="primary" onClick={() => begin()}>
                    {t.startMic}
                  </button>
                )}
              </div>
            )}
            {err && <p className="err">{err}</p>}
          </div>
        </section>
      )}

      {about && (
        <div className="about" role="dialog" aria-modal="true" aria-label={t.aboutTitle}>
          <div className="aboutInner">
            <header>
              <h2>{t.aboutTitle}</h2>
              <button onClick={() => setAbout(false)} aria-label={t.close}>
                ×
              </button>
            </header>
            <h3>Thank You for Watching</h3>
            {t.statement.map((s, i) => (
              <p key={i}>{s}</p>
            ))}
            <h4 className="creditHead">{t.creditTitle}</h4>
            <dl className="creditList">
              <dt>Concept &amp; Development</dt>
              <dd>
                <a href="https://www.mako-bouzu.com" target="_blank" rel="noopener noreferrer">
                  makobouzu
                </a>{" "}
                <span className="nowrap">(Makoto Amano)</span>
              </dd>
            </dl>
            <p className="credits">{engine === "cloud" ? t.noticeCloud : t.notice}</p>
            <p className="credits">{engine === "cloud" ? t.creditsCloud : t.credits}</p>
          </div>
        </div>
      )}
    </div>
  );
}

/** Full-screen TV static behind the title — low resolution, ~15 fps, with a slow rolling band. */
function Static() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    // square grains whatever the screen shape: ~170 cells along the longer side
    const cell = Math.max(innerWidth, innerHeight) / 170;
    const W = Math.ceil(innerWidth / cell), H = Math.ceil(innerHeight / cell);
    c.width = W;
    c.height = H;
    const g = c.getContext("2d")!;
    const img = g.createImageData(W, H);
    const px = new Uint32Array(img.data.buffer);
    let raf = 0, last = 0, roll = 0;
    const draw = (ts: number) => {
      raf = requestAnimationFrame(draw);
      if (ts - last < 66) return;
      last = ts;
      roll = (roll + 0.6) % (H + 30);
      for (let y = 0; y < H; y++) {
        const d = Math.abs(y - roll + 15);
        const band = d < 15 ? 0.55 + (d / 15) * 0.45 : 1; // darker rolling band
        for (let x = 0; x < W; x++) {
          const v = (Math.random() * 170 * band) | 0;
          px[y * W + x] = 0xff000000 | (v << 16) | (v << 8) | v;
        }
      }
      g.putImageData(img, 0, 0);
    };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) draw(1e9);
    else raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} className="static" aria-hidden />;
}

/** Live input level as a segmented meter (like a mixing desk), with a short peak hold. Drawn on a canvas, ~30 fps. */
function Meter({ src, on, label }: { src: React.RefObject<Listener | null>; on: boolean; label: string }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const val = useRef<HTMLElement>(null);
  useEffect(() => {
    const c = cv.current;
    if (!c) return;
    const SEG = 36, LO = -72, HOT = -12; // dBFS range shown; segments above HOT turn red
    let raf = 0, last = 0, hold = LO, holdT = 0, shown = -120, n = 0, W = 0, H = 0;
    const g = c.getContext("2d")!;
    const fit = () => {
      const dpr = Math.min(2, devicePixelRatio || 1);
      W = c.clientWidth;
      H = c.clientHeight;
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(c);
    const seg = (db: number) => Math.round(Math.max(0, Math.min(1, (db - LO) / -LO)) * SEG);
    const tick = (ts: number) => {
      raf = requestAnimationFrame(tick);
      if (ts - last < 33) return;
      last = ts;
      const db = on && src.current ? src.current.level() : -120;
      shown = Math.max(db, shown - 1.2); // fast attack, slow release
      if (shown > hold || ts - holdT > 1200) {
        hold = shown;
        holdT = ts;
      }
      const lit = seg(shown), pk = seg(hold);
      const gap = 2, w = (W - gap * (SEG - 1)) / SEG;
      g.clearRect(0, 0, W, H);
      for (let i = 0; i < SEG; i++) {
        const hot = LO + ((i + 1) / SEG) * -LO > HOT;
        const on_ = i < lit || i === pk - 1;
        g.fillStyle = on_ ? (hot ? "#ff3b4e" : i === pk - 1 && i >= lit ? "#9a9a9a" : "#f1f1f1") : "#2c2c2c";
        g.fillRect(i * (w + gap), 0, w, H);
      }
      if (val.current && ++n % 6 === 0) val.current.textContent = shown > -119 ? `${shown.toFixed(0)} dB` : "—";
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [on, src]);
  return (
    <div className="meter" aria-label={label}>
      <span className="ml">{label}</span>
      <canvas ref={cv} aria-hidden />
      <b ref={val}>—</b>
    </div>
  );
}

/** How much the automatic level is lifting the room right now (e.g. "+18 dB"). */
function AutoGain({ src, on }: { src: React.RefObject<Listener | null>; on: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!ref.current) return;
      const g = on && src.current ? src.current.auto() : 1;
      const db = 20 * Math.log10(g);
      ref.current.textContent = on ? `${db >= 0 ? "+" : ""}${db.toFixed(0)} dB` : "";
    }, 300);
    return () => clearInterval(id);
  }, [on, src]);
  return <span className="autoVal" ref={ref} />;
}

/** iPhone, iPad (also when it reports itself as a Mac) and Android devices. */
function isHandheld() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod|Android/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}
