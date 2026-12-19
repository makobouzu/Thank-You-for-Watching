/* Translation worker (module): Japanese → English captions, entirely in the browser (Marian opus-mt-ja-en, ~100 MB once).
 * Loaded only when someone reads Japanese captions with the English interface.
 * Messages in:  { type: "translate", id, text, lib, wasm }
 * Messages out: { type: "translation", id, text, ms } · { type: "error", id, error }
 */
let mt = null;
let loading = null;

async function load(lib, wasm) {
  const T = await import(lib);
  T.env.allowLocalModels = false;
  T.env.backends.onnx.wasm.wasmPaths = wasm;
  T.env.backends.onnx.wasm.numThreads = 1; // leave the other cores to Whisper
  mt = await T.pipeline("translation", "Xenova/opus-mt-ja-en", { dtype: "q8", device: "wasm" });
}

// one at a time, in order
let queue = Promise.resolve();

self.onmessage = (ev) => {
  const m = ev.data;
  if (m.type !== "translate") return;
  queue = queue.then(async () => {
    try {
      const t0 = performance.now();
      if (!mt) await (loading ??= load(m.lib, m.wasm));
      const out = await mt(m.text, { max_new_tokens: 64 });
      const text = (Array.isArray(out) ? out[0] : out)?.translation_text || "";
      self.postMessage({ type: "translation", id: m.id, text, ms: performance.now() - t0 });
    } catch (e) {
      loading = null;
      self.postMessage({ type: "error", id: m.id, error: String((e && e.message) || e) });
    }
  });
};
