import VENDOR from "./vendor.generated.json";

export type AsrLang = "japanese" | "english";

type Out =
  | { type: "progress"; file: string; loaded: number; total: number }
  | { type: "ready"; device: string; model: string }
  | { type: "unavailable" }
  | { type: "text"; id: number; text: string; ms: number }
  | { type: "error"; id?: number; error: string };

/** Whisper in a module worker; one request at a time (older chunks are dropped while busy). */
export class Asr {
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
export class Translator {
  private w: Worker | null = null;
  private seq = 0;
  private wait = new Map<number, (t: string | null) => void>();

  translate(text: string): Promise<string | null> {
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
