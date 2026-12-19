import VENDOR from "./vendor.generated.json";

export const MODEL = "onnx-community/whisper-tiny";
export type AsrLang = "japanese" | "english";

type Out =
  | { type: "progress"; file: string; loaded: number; total: number }
  | { type: "ready" }
  | { type: "text"; id: number; text: string; ms: number }
  | { type: "error"; id?: number; error: string };

/** Whisper in a module worker; one request at a time (older chunks are dropped while busy). */
export class Asr {
  private w: Worker;
  private seq = 0;
  private wait = new Map<number, { ok(t: { text: string; ms: number }): void; ng(e: Error): void }>();
  private files = new Map<string, { loaded: number; total: number }>();
  busy = false;

  constructor(private onProgress: (pct: number) => void) {
    const v = VENDOR.version;
    this.w = new Worker(`/asr-worker.js?v=${encodeURIComponent(v)}`, { type: "module" });
    this.w.onmessage = (e: MessageEvent<Out>) => this.handle(e.data);
  }

  private ready?: { ok(): void; ng(e: Error): void };

  load() {
    const v = VENDOR.version;
    return new Promise<void>((ok, ng) => {
      this.ready = { ok, ng };
      this.w.postMessage({ type: "load", lib: `/vendor/${v}/transformers.min.js`, wasm: `/vendor/${v}/`, model: MODEL });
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
      this.onProgress(100);
      this.ready?.ok();
    } else if (m.type === "text") {
      this.wait.get(m.id)?.ok({ text: m.text, ms: m.ms });
      this.wait.delete(m.id);
    } else if (m.type === "error") {
      if (m.id != null && this.wait.has(m.id)) {
        this.wait.get(m.id)!.ng(new Error(m.error));
        this.wait.delete(m.id);
      } else this.ready?.ng(new Error(m.error));
    }
  }
}
