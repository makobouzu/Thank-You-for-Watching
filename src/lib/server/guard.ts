import { dbEnabled, get, increment } from "./firestore";

/** Requests must come from this site's own pages (blocks other sites from spending the listening budget). */
export function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export const clientIp = (req: Request) =>
  (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("x-real-ip") || "unknown";

// Per-instance sliding window: a first line only (serverless instances do not share memory).
const hits = new Map<string, number[]>();
export function rateLimited(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= max) {
    hits.set(key, list);
    return true;
  }
  list.push(now);
  hits.set(key, list);
  if (hits.size > 5000) hits.clear();
  return false;
}

export const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

// ---- daily listening budget ------------------------------------------------------------------------
// Seconds of sound sent to the speech model per day (Japan time), all visitors together.
// Set on /admin (stored in Firestore: tyfw_settings/limits); DAILY_LISTEN_SECONDS (env) is the default, else 3600.
// With Firestore configured (FIREBASE_SERVICE_ACCOUNT) the count is shared by every server instance;
// without it each instance counts on its own, which is only a rough guard.
export const DEFAULT_SECONDS = parseInt(String(process.env.DAILY_LISTEN_SECONDS ?? "").replace(/\D/g, ""), 10) || 3600;
/** list prices for the admin page's estimates */
export const ASR_USD_PER_S = 0.0001;
export const MT_USD = 0.0004;

const jstNow = () => new Date(Date.now() + 9 * 3600_000);
export const today = () => jstNow().toISOString().slice(0, 10).replace(/-/g, "");
export const thisMonth = () => jstNow().toISOString().slice(0, 7).replace("-", "");

export type Engine = "local" | "cloud";
/** "local" (free, in the browser) unless DEFAULT_ENGINE=cloud; /admin overrides it. */
export const DEFAULT_ENGINE: Engine = (process.env.DEFAULT_ENGINE || "").trim() === "cloud" ? "cloud" : "local";

let cache: { at: number; seconds: number; engine: Engine } | null = null;
/** the admin settings (tyfw_settings/limits), cached for a minute per server */
export async function settings(fresh = false): Promise<{ seconds: number; engine: Engine }> {
  if (!dbEnabled()) return { seconds: DEFAULT_SECONDS, engine: DEFAULT_ENGINE };
  if (!fresh && cache && Date.now() - cache.at < 60_000) return cache;
  let seconds = DEFAULT_SECONDS, engine = DEFAULT_ENGINE;
  try {
    const d = await get("tyfw_settings", "limits");
    if (d && Number.isFinite(Number(d.seconds))) seconds = Math.max(0, Math.round(Number(d.seconds)));
    if (d && (d.engine === "local" || d.engine === "cloud")) engine = d.engine;
  } catch (e) {
    console.error("settings", e);
  }
  cache = { at: Date.now(), seconds, engine };
  return cache;
}
export const dailyLimit = async (fresh = false) => (await settings(fresh)).seconds;
export const forgetLimit = () => (cache = null);

// counts kept in this server's memory when there is no Firestore
export const local = { day: "", seconds: 0, chunks: 0, mt: 0 };
function localDay() {
  const d = today();
  if (local.day !== d) Object.assign(local, { day: d, seconds: 0, chunks: 0, mt: 0 });
}

/** Adds `seconds` to today's total; false when the day's budget is spent. */
export async function spendSeconds(seconds: number): Promise<boolean> {
  const limit = await dailyLimit();
  if (dbEnabled()) {
    try {
      const [total] = await Promise.all([
        increment("tyfw_counters", `day-${today()}`, "seconds", seconds),
        increment("tyfw_counters", `day-${today()}`, "chunks", 1),
        increment("tyfw_counters", `month-${thisMonth()}`, "seconds", seconds),
        increment("tyfw_counters", `month-${thisMonth()}`, "chunks", 1),
      ]);
      return total <= limit;
    } catch (e) {
      console.error("listen counter", e);
    }
  }
  localDay();
  local.seconds += seconds;
  local.chunks += 1;
  return local.seconds <= limit;
}

/** One caption translated (for the cost estimate). */
export async function countTranslation() {
  if (dbEnabled()) {
    try {
      await Promise.all([
        increment("tyfw_counters", `day-${today()}`, "mt", 1),
        increment("tyfw_counters", `month-${thisMonth()}`, "mt", 1),
      ]);
      return;
    } catch (e) {
      console.error("mt counter", e);
    }
  }
  localDay();
  local.mt += 1;
}
