/* Speech recognition worker (module). Runs Whisper entirely in the browser.
 * Messages in:  { type: "load", lib, wasm, tier: "fast" | "best" }
 *               { type: "run", id, audio: Float32Array (16 kHz mono), lang }
 * Messages out: { type: "progress", file, loaded, total } · { type: "ready", device, model } · { type: "unavailable" }
 *               { type: "text", id, text, ms } · { type: "error", id?, error }
 *
 * Only whisper-tiny (q8: encoder 10 MB + decoder 31 MB, the smallest build), on WebAssembly. Larger models were tried
 * (base on WebGPU, small) and hallucinate from silence in much the same way, so the extra download is not worth it.
 * tier "best" answers "unavailable".
 */
let T = null;
let asr = null;

const CPU = { model: "onnx-community/whisper-tiny", device: "wasm", dtype: "q8" };

const progress = (p) => {
  if (p.status === "progress") self.postMessage({ type: "progress", file: p.file, loaded: p.loaded, total: p.total });
};

async function loadAsr(tier) {
  const tries = [CPU];
  let last;
  for (const c of tries) {
    try {
      asr = await T.pipeline("automatic-speech-recognition", c.model, { dtype: c.dtype, device: c.device, progress_callback: progress });
      // warm up once so the first real chunk is not slow (shader compilation on WebGPU)
      await asr(new Float32Array(16000), { language: "japanese", task: "transcribe", max_new_tokens: 4 });
      return c;
    } catch (e) {
      last = e;
      asr = null;
    }
  }
  throw last;
}

self.onmessage = async (ev) => {
  const m = ev.data;
  try {
    if (m.type === "load") {
      if (!T) {
        T = await import(m.lib);
        T.env.allowLocalModels = false;
        T.env.backends.onnx.wasm.wasmPaths = m.wasm; // self-hosted ONNX Runtime
        // the page is cross-origin isolated (COOP + COEP), so ONNX Runtime may use several threads
        // phones get at most 2 threads: each thread holds its own copy of the model's working memory
        const handheld = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
        T.env.backends.onnx.wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(handheld ? 2 : 4, (navigator.hardwareConcurrency || 2) - 1)) : 1;
      }
      if (m.tier === "best") {
        self.postMessage({ type: "unavailable" });
        return;
      }
      const c = await loadAsr(m.tier);
      self.postMessage({ type: "ready", device: c.device, model: c.model.split("/").pop() });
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
