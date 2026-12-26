import { dbEnabled, getMany, upsert } from "@/lib/server/firestore";
import { adminHeaders, checkAdmin } from "@/lib/server/admin";
import { ASR_USD_PER_S, DEFAULT_ENGINE, DEFAULT_SECONDS, MT_USD, forgetLimit, local, sameOrigin, settings, today } from "@/lib/server/guard";
import { ASR_MODEL, MT_MODEL, credits } from "@/lib/server/gateway";
import { usdJpy } from "@/lib/server/fx";

export const runtime = "nodejs";

const out = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", ...adminHeaders } });

async function gate(req: Request) {
  const a = await checkAdmin(req);
  if (a === "off") return out({ error: "not_found" }, 404);
  if (a === "slow") return out({ error: "slow_down" }, 429);
  if (a === "denied") return out({ error: "denied" }, 401);
  return null;
}

type Row = { id: string; seconds: number; chunks: number; mt: number };
const row = (id: string, d?: Record<string, unknown>): Row => ({
  id,
  seconds: Number(d?.seconds ?? 0),
  chunks: Number(d?.chunks ?? 0),
  mt: Number(d?.mt ?? 0),
});

/** GET → credit, today's listening time against the limit, and the last 62 days / 24 months. */
export async function GET(req: Request) {
  const g = await gate(req);
  if (g) return g;
  const db = dbEnabled();
  const now = new Date(Date.now() + 9 * 3600_000);
  const dayIds = Array.from({ length: 62 }, (_, i) => `day-${new Date(now.getTime() - i * 86400_000).toISOString().slice(0, 10).replace(/-/g, "")}`);
  const monthIds = Array.from({ length: 24 }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    return `month-${d.toISOString().slice(0, 7).replace("-", "")}`;
  });
  try {
    const [set, credit, fx, days, months] = await Promise.all([
      settings(true),
      credits(req.headers.get("x-vercel-oidc-token")),
      usdJpy(),
      db ? getMany("tyfw_counters", dayIds) : Promise.resolve({} as Record<string, Record<string, unknown>>),
      db ? getMany("tyfw_counters", monthIds) : Promise.resolve({} as Record<string, Record<string, unknown>>),
    ]);
    const dayRows = dayIds.map((id) => row(id.slice(4), days[id])).filter((r) => r.chunks || r.mt);
    const monthRows = monthIds.map((id) => row(id.slice(6), months[id])).filter((r) => r.chunks || r.mt);
    const todayRow = db ? row(today(), days[`day-${today()}`]) : { id: today(), seconds: local.day === today() ? local.seconds : 0, chunks: local.day === today() ? local.chunks : 0, mt: local.day === today() ? local.mt : 0 };
    return out({
      db,
      limit: set.seconds,
      defaultLimit: DEFAULT_SECONDS,
      engine: set.engine,
      defaultEngine: DEFAULT_ENGINE,
      today: todayRow,
      total: monthRows.reduce((a, r) => ({ id: "all", seconds: a.seconds + r.seconds, chunks: a.chunks + r.chunks, mt: a.mt + r.mt }), { id: "all", seconds: 0, chunks: 0, mt: 0 }),
      days: dayRows,
      months: monthRows,
      price: { asrPerSecond: ASR_USD_PER_S, mt: MT_USD },
      models: { asr: ASR_MODEL, mt: MT_MODEL },
      credit,
      fx,
    });
  } catch (e) {
    console.error("admin", e);
    return out({ error: "storage" }, 500);
  }
}

/** POST {seconds?, engine?} → changes the daily listening limit and/or the engine (Firestore needed). */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return out({ error: "forbidden" }, 403);
  const g = await gate(req);
  if (g) return g;
  if (!dbEnabled()) return out({ error: "offline" }, 503);
  let body: { seconds?: unknown; engine?: unknown };
  try {
    body = await req.json();
  } catch {
    return out({ error: "bad_request" }, 400);
  }
  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (body.seconds !== undefined) {
    const seconds = Math.round(Number(body.seconds));
    if (!Number.isFinite(seconds) || seconds < 0 || seconds > 24 * 3600) return out({ error: "bad_request" }, 400);
    patch.seconds = seconds;
  }
  if (body.engine !== undefined) {
    if (body.engine !== "local" && body.engine !== "cloud") return out({ error: "bad_request" }, 400);
    patch.engine = body.engine;
  }
  await upsert("tyfw_settings", "limits", patch);
  forgetLimit();
  return out({ ok: true });
}
