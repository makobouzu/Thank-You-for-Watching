/**
 * USD → JPY for the admin page's yen figures. Fetched from a free public rate service at most twice a day;
 * falls back to USD_JPY (env) or 150 when it cannot be reached. Only used for display.
 */
let cache: { at: number; rate: number; source: string } | null = null;

export async function usdJpy(): Promise<{ rate: number; source: string }> {
  if (cache && Date.now() - cache.at < 12 * 3600_000) return cache;
  const fallback = Number(String(process.env.USD_JPY ?? "").trim()) || 150;
  try {
    const r = await fetch("https://open.er-api.com/v6/latest/USD", { signal: AbortSignal.timeout(5000), cache: "no-store" });
    const j = (await r.json()) as { rates?: { JPY?: number } };
    const rate = Number(j.rates?.JPY);
    if (r.ok && rate > 50 && rate < 500) {
      cache = { at: Date.now(), rate, source: "open.er-api.com" };
      return cache;
    }
  } catch {}
  return { rate: fallback, source: "fixed" };
}
