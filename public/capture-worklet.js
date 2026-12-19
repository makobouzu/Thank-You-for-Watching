/* Microphone capture with an automatic level (as in VOICE | NOISE, "NOISE" mode).
 * Phones deliver a much quieter signal than laptops. The room's own background is lifted towards a
 * common level, so the machine hears a comparable "silence" on every device — while loud moments
 * are kept clear of clipping. The manual gain is applied before this node.
 *
 * Output: the processed signal (for the level meter).
 * Port:   Float32Array blocks of 4096 processed samples · { type: "agc", gain } a few times a second.
 * In:     { type: "agc", on: boolean }
 */
const AMBIENT = 0.012; // ≈ −38 dBFS for the room's background
const PEAK_MAX = 0.35; // loud moments never pushed above ≈ −9 dBFS
const MAX_GAIN = 63; // ≈ +36 dB (phone microphones with processing switched off are very quiet)
const MIN_GAIN = 0.5;

class Capture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buf = new Float32Array(4096);
    this.n = 0;
    this.on = true;
    this.peak = 0.02; // level of what is happening (fast up, ~1.5 s down)
    this.floor = 0.002; // the room's background (fast down, slow up)
    this.agc = 1;
    this.applied = 1;
    this.report = 0;
    // per-render-quantum coefficients from VOICE | NOISE's 10 ms frame constants
    const q = 128 / sampleRate / 0.01;
    this.kPeak = Math.pow(0.9934, q);
    this.kFloorDown = 1 - Math.pow(1 - 0.2, q);
    this.kFloorUp = Math.pow(1.0003, q);
    this.kDown = 1 - Math.pow(1 - 0.3, q);
    this.kUp = 1 - Math.pow(1 - 0.008, q);
    this.port.onmessage = (e) => {
      if (e.data && e.data.type === "agc") this.on = !!e.data.on;
    };
  }

  process(inputs, outputs) {
    const ch = inputs[0] && inputs[0][0];
    const out = outputs[0] && outputs[0][0];
    if (!ch) return true;
    let e = 0;
    for (let i = 0; i < ch.length; i++) e += ch[i] * ch[i];
    const rms = Math.sqrt(e / ch.length);
    this.peak = Math.max(rms, this.peak * this.kPeak);
    this.floor = rms < this.floor ? this.floor + (rms - this.floor) * this.kFloorDown : this.floor * this.kFloorUp;
    if (this.on) {
      const want = Math.min(MAX_GAIN, Math.max(MIN_GAIN, Math.min(AMBIENT / Math.max(this.floor, 1e-5), PEAK_MAX / Math.max(this.peak, 1e-5))));
      this.agc += (want - this.agc) * (want < this.agc ? this.kDown : this.kUp); // down fast, up slowly
    } else {
      this.agc = 1;
    }
    const g0 = this.applied, g1 = this.agc;
    for (let i = 0; i < ch.length; i++) {
      let x = ch[i] * (g0 + ((g1 - g0) * i) / ch.length);
      const ax = Math.abs(x);
      if (ax > 0.8) x = Math.sign(x) * (0.8 + 0.2 * Math.tanh((ax - 0.8) / 0.2)); // soft ceiling
      if (out) out[i] = x;
      this.buf[this.n++] = x;
      if (this.n === this.buf.length) {
        this.port.postMessage(this.buf.slice(0));
        this.n = 0;
      }
    }
    this.applied = g1;
    if (++this.report >= 64) {
      this.report = 0;
      this.port.postMessage({ type: "agc", gain: this.agc });
    }
    return true;
  }
}
registerProcessor("capture", Capture);
