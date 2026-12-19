/** The microphone, raw: no browser echo cancellation, noise suppression or automatic gain. */

export const SR = 16000; // Whisper's sample rate
export const CHUNK_S = 3; // seconds of sound per transcription
export const GAIN_MIN = -12; // dB
export const GAIN_MAX = 40; // dB

export function dbfs(a: Float32Array) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * a[i];
  const rms = Math.sqrt(s / Math.max(1, a.length));
  return rms > 0 ? 20 * Math.log10(rms) : -120;
}

/** box-filtered linear resampling to 16 kHz (enough for speech recognition) */
export function resample(input: Float32Array, from: number) {
  if (from === SR) return input;
  const ratio = from / SR;
  const out = new Float32Array(Math.floor(input.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const a = Math.floor(i * ratio), b = Math.min(input.length, Math.floor((i + 1) * ratio));
    let s = 0;
    for (let j = a; j < b; j++) s += input[j];
    out[i] = s / Math.max(1, b - a);
  }
  return out;
}

export interface Listener {
  stop(): void;
  /** current input level after the gain, in dBFS */
  level(): number;
  /** manual input gain in dB */
  setGain(db: number): void;
  /** automatic level on / off */
  setAuto(on: boolean): void;
  /** gain the automatic level is applying right now (linear) */
  auto(): number;
}

/** Calls onChunk every CHUNK_S seconds with 16 kHz audio (after the manual gain and the automatic level). */
export async function listen(gainDb: number, autoOn: boolean, onChunk: (a: Float32Array, db: number) => void): Promise<Listener> {
  const stream = await navigator.mediaDevices.getUserMedia({
    // keep the room as it is
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
  });
  const ctx = new AudioContext();
  await ctx.audioWorklet.addModule("/capture-worklet.js");
  const src = ctx.createMediaStreamSource(stream);
  const gain = ctx.createGain();
  gain.gain.value = Math.pow(10, gainDb / 20);
  const meter = ctx.createAnalyser();
  meter.fftSize = 1024;
  const node = new AudioWorkletNode(ctx, "capture");
  const mute = ctx.createGain();
  mute.gain.value = 0; // keep the graph running without playing the mic back
  // mic → manual gain → automatic level (worklet) → meter, and a muted path that keeps the graph running
  src.connect(gain).connect(node);
  node.connect(meter);
  node.connect(mute).connect(ctx.destination);
  node.port.postMessage({ type: "agc", on: autoOn });

  let buf = new Float32Array(SR * CHUNK_S);
  let n = 0;
  let autoGain = 1;
  node.port.onmessage = (e: MessageEvent<Float32Array | { type: "agc"; gain: number }>) => {
    if (!(e.data instanceof Float32Array)) {
      autoGain = e.data.gain;
      return;
    }
    const r = resample(e.data, ctx.sampleRate);
    for (let i = 0; i < r.length; i++) {
      buf[n++] = r[i];
      if (n === buf.length) {
        const full = buf;
        buf = new Float32Array(SR * CHUNK_S);
        n = 0;
        onChunk(full, dbfs(full));
      }
    }
  };
  if (ctx.state === "suspended") await ctx.resume().catch(() => {});
  const frame = new Float32Array(meter.fftSize);
  return {
    stop: () => {
      node.port.onmessage = null;
      stream.getTracks().forEach((t) => t.stop());
      ctx.close().catch(() => {});
    },
    level: () => {
      meter.getFloatTimeDomainData(frame);
      return dbfs(frame);
    },
    setGain: (db: number) => {
      gain.gain.setTargetAtTime(Math.pow(10, db / 20), ctx.currentTime, 0.05);
    },
    setAuto: (on: boolean) => node.port.postMessage({ type: "agc", on }),
    auto: () => autoGain,
  };
}
