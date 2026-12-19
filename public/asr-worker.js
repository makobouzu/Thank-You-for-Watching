/* Speech recognition worker (module). Runs Whisper entirely in the browser.
 * Messages in:  { type: "load", lib, wasm, model }
 *               { type: "run", id, audio: Float32Array (16 kHz mono), lang }
 * Messages out: { type: "progress", file, loaded, total } · { type: "ready" }
 *               { type: "text", id, text, ms } · { type: "error", id?, error }
 */
let T = null;
let asr = null;

self.onmessage = async (ev) => {
  const m = ev.data;
  try {
    if (m.type === "load") {
      if (!T) {
        T = await import(m.lib);
        T.env.allowLocalModels = false;
        T.env.backends.onnx.wasm.wasmPaths = m.wasm; // self-hosted ONNX Runtime
        T.env.backends.onnx.wasm.numThreads = 1; // no cross-origin isolation needed
      }
      asr = await T.pipeline("automatic-speech-recognition", m.model, {
        dtype: "q8",
        device: "wasm",
        progress_callback: (p) => {
          if (p.status === "progress") self.postMessage({ type: "progress", file: p.file, loaded: p.loaded, total: p.total });
        },
      });
      self.postMessage({ type: "ready" });
    } else if (m.type === "run") {
      if (!asr) throw new Error("model not loaded");
      const t0 = performance.now();
      // No voice-activity detection on purpose: the silence is the input.
      const out = await asr(m.audio, { language: m.lang, task: "transcribe", max_new_tokens: 48 });
      self.postMessage({ type: "text", id: m.id, text: (out && out.text) || "", ms: performance.now() - t0 });
    }
  } catch (e) {
    self.postMessage({ type: "error", id: m.id, error: String((e && e.message) || e) });
  }
};
