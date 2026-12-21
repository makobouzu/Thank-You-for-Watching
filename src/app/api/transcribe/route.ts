import { settings, clientIp, json, rateLimited, sameOrigin, spendSeconds } from "@/lib/server/guard";
import { GatewayError, transcribe } from "@/lib/server/gateway";

export const runtime = "nodejs";
export const maxDuration = 30;

const MAX_B64 = 400_000; // ~ 12 s of 16 kHz mono 16-bit WAV

/** POST {audio: base64 WAV (16 kHz mono), lang: "japanese" | "english"} → {text}. Nothing is stored. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "forbidden" }, 403);
  // the paid engine is off unless switched on in /admin
  if ((await settings()).engine !== "cloud") return json({ error: "off" }, 403);
  if (rateLimited(`asr:${clientIp(req)}`, 30, 60_000)) return json({ error: "slow_down" }, 429);
  let audio = "", lang: "ja" | "en" = "ja";
  try {
    const b = (await req.json()) as { audio?: unknown; lang?: unknown };
    audio = typeof b.audio === "string" ? b.audio : "";
    lang = b.lang === "english" ? "en" : "ja";
  } catch {}
  if (!audio || audio.length > MAX_B64 || !/^[A-Za-z0-9+/=]+$/.test(audio)) return json({ error: "bad_request" }, 400);
  // seconds of sound in this chunk (WAV: 44-byte header, 2 bytes per sample at 16 kHz)
  const seconds = Math.max(1, Math.round(((audio.length * 3) / 4 - 44) / 32000));
  if (!(await spendSeconds(seconds))) return json({ error: "closed_today" }, 429);
  const t = Date.now();
  try {
    const text = await transcribe(audio, lang, req.headers.get("x-vercel-oidc-token"));
    return json({ text, ms: Date.now() - t });
  } catch (e) {
    return json({ error: e instanceof GatewayError ? e.message : "upstream" }, 502);
  }
}
