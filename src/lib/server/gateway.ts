/** Vercel AI Gateway: speech recognition (Whisper) and caption translation. Server only. */
const BASE = "https://ai-gateway.vercel.sh";
export const ASR_MODEL = (process.env.ASR_MODEL || "").trim() || "openai/whisper-1";
export const MT_MODEL = (process.env.MT_MODEL || "").trim() || "google/gemini-3-flash";

export class GatewayError extends Error {}

function key(oidc: string | null) {
  const k = (process.env.AI_GATEWAY_API_KEY || "").trim() || oidc || process.env.VERCEL_OIDC_TOKEN;
  if (!k) throw new GatewayError("no_gateway");
  return k;
}

/** The team's AI Gateway credit: remaining balance and lifetime spend, in USD (null if it cannot be read). */
export async function credits(oidc: string | null): Promise<{ balance: number; used: number } | null> {
  try {
    const res = await fetch(`${BASE}/v1/credits`, { headers: { Authorization: `Bearer ${key(oidc)}` }, signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (!res.ok) return null;
    const j = (await res.json()) as { balance?: string; total_used?: string };
    return { balance: Number(j.balance ?? NaN), used: Number(j.total_used ?? NaN) };
  } catch {
    return null;
  }
}

/** One chunk of WAV audio → text. The audio is not stored anywhere. */
export async function transcribe(wavB64: string, lang: "ja" | "en", oidc: string | null) {
  const res = await fetch(`${BASE}/v4/ai/transcription-model`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key(oidc)}`,
      "ai-gateway-protocol-version": "0.0.1",
      "ai-transcription-model-specification-version": "4",
      "ai-model-id": ASR_MODEL,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ audio: wavB64, mediaType: "audio/wav", providerOptions: { openai: { language: lang, temperature: 0 } } }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) {
    console.error("transcribe", res.status, (await res.text().catch(() => "")).slice(0, 300));
    throw new GatewayError(res.status === 402 || res.status === 403 ? "no_credit" : "upstream");
  }
  const j = (await res.json()) as { text?: string };
  return String(j.text ?? "");
}

/** A short caption into the other language. */
export async function translate(text: string, to: "ja" | "en", oidc: string | null) {
  const res = await fetch(`${BASE}/v1/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key(oidc)}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MT_MODEL,
      messages: [
        {
          role: "system",
          content: `Translate the user's subtitle line into natural ${to === "ja" ? "Japanese" : "English"}, as a subtitle would read. Keep it short and literal. Reply with the translation only.`,
        },
        { role: "user", content: text },
      ],
      max_tokens: 200,
      temperature: 0,
      reasoning_effort: "low",
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    console.error("translate", res.status, (await res.text().catch(() => "")).slice(0, 300));
    throw new GatewayError("upstream");
  }
  const j = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  return String(j.choices?.[0]?.message?.content ?? "").trim().replace(/^["“]|["”]$/g, "");
}
