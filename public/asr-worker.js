/* Speech recognition worker (module). Runs Whisper entirely in the browser.
 * Messages in:  { type: "load", lib, wasm }
 *               { type: "run", id, audio: Float32Array (16 kHz mono), lang }
 * Messages out: { type: "progress", file, loaded, total } · { type: "ready", device, model }
 *               { type: "text", id, text, ms } · { type: "error", id?, error }
 *
 * With WebGPU (recent iPhone / Chrome) a larger model runs on the GPU: whisper-base, faster and more accurate than
 * whisper-tiny on the CPU. Without it, whisper-tiny on WebAssembly.
 */
let T = null;
let asr = null;

const GPU = { model: "onnx-community/whisper-base", device: "webgpu", dtype: { encoder_model: "fp32", decoder_model_merged: "q4" } };
const CPU = { model: "onnx-community/whisper-tiny", device: "wasm", dtype: "q8" };

const progress = (p) => {
  if (p.status === "progress") self.postMessage({ type: "progress", file: p.file, loaded: p.loaded, total: p.total });
};

async function hasWebGPU() {
  try {
    if (!self.navigator || !navigator.gpu) return false;
    return !!(await navigator.gpu.requestAdapter());
  } catch {
    return false;
  }
}

async function loadAsr() {
  const tries = (await hasWebGPU()) ? [GPU, CPU] : [CPU];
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
        T.env.backends.onnx.wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)) : 1;
      }
      const c = await loadAsr();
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
