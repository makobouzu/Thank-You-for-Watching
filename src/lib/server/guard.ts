import { dbEnabled, increment } from "./firestore";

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
// DAILY_LISTEN_SECONDS (env) sets it; default 3600 = one hour a day.
// With Firestore configured (FIREBASE_SERVICE_ACCOUNT) the count is shared by every server instance;
// without it each instance counts on its own, which is only a rough guard.
export const DAILY_SECONDS = parseInt(String(process.env.DAILY_LISTEN_SECONDS ?? "").replace(/\D/g, ""), 10) || 3600;
const today = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10).replace(/-/g, "");
let localDay = "";
let localSeconds = 0;

/** Adds `seconds` to today's total; false when the day's budget is spent. */
export async function spendSeconds(seconds: number): Promise<boolean> {
  const day = today();
  if (dbEnabled()) {
    try {
      const total = await increment("tyfw_counters", `day-${day}`, "seconds", seconds);
      return total <= DAILY_SECONDS;
    } catch (e) {
      console.error("listen counter", e);
    }
  }
  if (day !== localDay) {
    localDay = day;
    localSeconds = 0;
  }
  localSeconds += seconds;
  return localSeconds <= DAILY_SECONDS;
}
