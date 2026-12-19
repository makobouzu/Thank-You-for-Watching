/** Audio sources: the microphone (raw, no browser noise suppression) or a synthetic empty room. */

export const SR = 16000; // Whisper's sample rate
export const CHUNK_S = 5; // seconds of sound per transcription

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

/** An empty room: faint white noise around −65 dBFS (the probe that made Whisper say “ご視聴ありがとうございました”). */
export function emptyRoom(seed: number) {
  let s = seed >>> 0 || 1;
  const a = new Float32Array(SR * CHUNK_S);
  for (let i = 0; i < a.length; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    a[i] = ((s / 4294967296) * 2 - 1) * 0.001;
  }
  return a;
}

export type Source = "mic" | "room";

export interface Listener {
  stop(): void;
  /** instantaneous input level for the visuals (dBFS) */
  level(): number;
}

/** Calls onChunk every CHUNK_S seconds with 16 kHz audio. */
export async function listen(source: Source, onChunk: (a: Float32Array, db: number) => void): Promise<Listener> {
  if (source === "room") {
    let seed = (Math.random() * 1e9) | 0;
    let lvl = -65;
    const id = window.setInterval(() => {
      const a = emptyRoom(seed++);
      lvl = dbfs(a);
      onChunk(a, lvl);
    }, CHUNK_S * 1000);
    return { stop: () => clearInterval(id), level: () => lvl + (Math.random() - 0.5) * 2 };
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    // keep the room as it is: no echo cancellation, noise suppression or gain control
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
  });
  const ctx = new AudioContext();
  await ctx.audioWorklet.addModule("/capture-worklet.js");
  const src = ctx.createMediaStreamSource(stream);
  const node = new AudioWorkletNode(ctx, "capture");
  const mute = ctx.createGain();
  mute.gain.value = 0; // keep the graph running without playing the mic back
  src.connect(node).connect(mute).connect(ctx.destination);

  let buf = new Float32Array(SR * CHUNK_S);
  let n = 0;
  let lvl = -120;
  node.port.onmessage = (e: MessageEvent<Float32Array>) => {
    const r = resample(e.data, ctx.sampleRate);
    lvl = dbfs(r);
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
  return {
    stop: () => {
      node.port.onmessage = null;
      stream.getTracks().forEach((t) => t.stop());
      ctx.close().catch(() => {});
    },
    level: () => lvl,
  };
}
