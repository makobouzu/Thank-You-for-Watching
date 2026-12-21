import { SR } from "./audio";

export type AsrLang = "japanese" | "english";

/** 16 kHz mono float samples → base64 16-bit PCM WAV */
function wavBase64(a: Float32Array) {
  const n = a.length;
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, 36 + n * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, SR, true);
  v.setUint32(28, SR * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, a[i])) * 0x7fff, true);
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/**
 * Whisper (OpenAI's hosted large model) through this site's server. Each chunk of sound is sent, transcribed
 * and discarded; nothing is stored. One request at a time: chunks that arrive while one is in flight are dropped.
 * Rejects with Error("closed_today") once the day's listening budget is spent.
 */
export class Asr {
  busy = false;
  ready = false;
  info: { model: string; device: string } | null = null;

  constructor(private onProgress: (pct: number) => void) {}

  /** nothing to download; resolves at once ("best" is the same model, so there is nothing to upgrade to) */
  async load(tier: "fast" | "best" = "fast") {
    if (tier === "best") return false;
    this.ready = true;
    this.info = { model: "whisper-1", device: "cloud" };
    this.onProgress(100);
    return true;
  }

  async run(audio: Float32Array, lang: AsrLang) {
    this.busy = true;
    try {
      const res = await fetch("/api/transcribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ audio: wavBase64(audio), lang }),
      });
      const j = (await res.json().catch(() => ({}))) as { text?: string; ms?: number; error?: string };
      if (!res.ok) throw new Error(j.error || "upstream");
      return { text: j.text ?? "", ms: j.ms ?? 0 };
    } finally {
      this.busy = false;
    }
  }

  dispose() {}
}

/** Captions into the other language, through this site's server. */
export class Translator {
  async translate(text: string, to: "en" | "ja" = "en"): Promise<string | null> {
    try {
      const res = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, to }),
      });
      if (!res.ok) return null;
      return ((await res.json()) as { text?: string }).text || null;
    } catch {
      return null;
    }
  }

  dispose() {}
}
