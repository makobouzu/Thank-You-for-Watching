import VENDOR from "./vendor.generated.json";
import { SR } from "./audio";

export type AsrLang = "japanese" | "english";
/** "local" = free Whisper tiny/base in the browser; "cloud" = paid whisper-1 through this site's server. Chosen on /admin. */
export type Engine = "local" | "cloud";

export interface Asr {
  busy: boolean;
  ready: boolean;
  info: { model: string; device: string } | null;
  load(tier?: "fast" | "best"): Promise<boolean>;
  run(audio: Float32Array, lang: AsrLang): Promise<{ text: string; ms: number }>;
  dispose(): void;
}
export interface Translator {
  translate(text: string, to?: "en" | "ja"): Promise<string | null>;
  dispose(): void;
}

/** Which engine the site runs today (falls back to the free one). */
export async function currentEngine(): Promise<Engine> {
  try {
    const r = await fetch("/api/engine", { cache: "no-store" });
    const j = (await r.json()) as { engine?: string };
    return j.engine === "cloud" ? "cloud" : "local";
  } catch {
    return "local";
  }
}

export const makeAsr = (e: Engine, onProgress: (pct: number) => void): Asr => (e === "cloud" ? new CloudAsr(onProgress) : new LocalAsr(onProgress));
export const makeTranslator = (e: Engine): Translator => (e === "cloud" ? new CloudTranslator() : new LocalTranslator());

// ---------------------------------------------------------------- free: in the browser
type Out =
  | { type: "progress"; file: string; loaded: number; total: number }
  | { type: "ready"; device: string; model: string }
  | { type: "unavailable" }
  | { type: "text"; id: number; text: string; ms: number }
  | { type: "error"; id?: number; error: string };

/** Whisper in a module worker; one request at a time (older chunks are dropped while busy). */
export class LocalAsr implements Asr {
  private w: Worker;
  private seq = 0;
  private wait = new Map<number, { ok(t: { text: string; ms: number }): void; ng(e: Error): void }>();
  private files = new Map<string, { loaded: number; total: number }>();
  busy = false;
  ready = false;
  /** which model and backend actually loaded, e.g. { model: "whisper-base", device: "webgpu" } */
  info: { model: string; device: string } | null = null;

  constructor(private onProgress: (pct: number) => void) {
    const v = VENDOR.version;
    this.w = new Worker(`/asr-worker.js?v=${encodeURIComponent(v)}`, { type: "module" });
    this.w.onmessage = (e: MessageEvent<Out>) => this.handle(e.data);
  }

  private pending?: { ok(loaded: boolean): void; ng(e: Error): void };

  /** "fast" = whisper-tiny on the CPU; "best" = whisper-base on WebGPU. Resolves false if "best" is not available here. */
  load(tier: "fast" | "best" = "fast") {
    const v = VENDOR.version;
    return new Promise<boolean>((ok, ng) => {
      this.pending = { ok, ng };
      this.w.postMessage({ type: "load", lib: `/vendor/${v}/transformers.min.js`, wasm: `/vendor/${v}/`, tier });
    });
  }

  run(audio: Float32Array, lang: AsrLang) {
    const id = ++this.seq;
    this.busy = true;
    return new Promise<{ text: string; ms: number }>((ok, ng) => {
      this.wait.set(id, { ok, ng });
      this.w.postMessage({ type: "run", id, audio, lang }, [audio.buffer]);
    }).finally(() => {
      this.busy = false;
    });
  }

  dispose() {
    this.w.terminate();
  }

  private handle(m: Out) {
    if (m.type === "progress") {
      this.files.set(m.file, { loaded: m.loaded, total: m.total });
      let a = 0, b = 0;
      this.files.forEach((f) => {
        a += f.loaded;
        b += f.total;
      });
      this.onProgress(b ? Math.min(99, Math.floor((a / b) * 100)) : 0);
    } else if (m.type === "ready") {
      this.info = { model: m.model, device: m.device };
      this.ready = true;
      this.onProgress(100);
      this.pending?.ok(true);
    } else if (m.type === "unavailable") {
      this.pending?.ok(false);
    } else if (m.type === "text") {
      this.wait.get(m.id)?.ok({ text: m.text, ms: m.ms });
      this.wait.delete(m.id);
    } else if (m.type === "error") {
      if (m.id != null && this.wait.has(m.id)) {
        this.wait.get(m.id)!.ng(new Error(m.error));
        this.wait.delete(m.id);
      } else this.pending?.ng(new Error(m.error));
    }
  }
}

/** Japanese → English for captions, in its own worker so it never delays recognition. Loaded on first use. */
export class LocalTranslator implements Translator {
  private w: Worker | null = null;
  private seq = 0;
  private wait = new Map<number, (t: string | null) => void>();

  translate(text: string, to: "en" | "ja" = "en"): Promise<string | null> {
    if (to !== "en") return Promise.resolve(null); // the in-browser model only goes Japanese → English
    const v = VENDOR.version;
    if (!this.w) {
      this.w = new Worker(`/mt-worker.js?v=${encodeURIComponent(v)}`, { type: "module" });
      this.w.onmessage = (e: MessageEvent<{ type: string; id: number; text?: string }>) => {
        const done = this.wait.get(e.data.id);
        this.wait.delete(e.data.id);
        done?.(e.data.type === "translation" ? e.data.text || null : null);
      };
    }
    const id = ++this.seq;
    return new Promise((ok) => {
      this.wait.set(id, ok);
      this.w!.postMessage({ type: "translate", id, text, lib: `/vendor/${v}/transformers.min.js`, wasm: `/vendor/${v}/` });
    });
  }

  dispose() {
    this.w?.terminate();
    this.w = null;
    this.wait.forEach((f) => f(null));
    this.wait.clear();
  }
}

// ---------------------------------------------------------------- paid: through the server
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
export class CloudAsr implements Asr {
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
export class CloudTranslator implements Translator {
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
