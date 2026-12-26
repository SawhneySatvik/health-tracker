/** Sound as a WAV file: one channel, 16 bits. What every speech service reads. */
export function wav(samples: Float32Array, rate = 16_000): Uint8Array<ArrayBuffer> {
  const out = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const word = (at: number, s: string) => [...s].forEach((c, i) => out.setUint8(at + i, c.charCodeAt(0)));
  word(0, "RIFF"); out.setUint32(4, 36 + samples.length * 2, true); word(8, "WAVEfmt "); out.setUint32(16, 16, true);
  out.setUint16(20, 1, true); out.setUint16(22, 1, true); out.setUint32(24, rate, true); out.setUint32(28, rate * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true);
  word(36, "data"); out.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 0x7fff, true));
  return new Uint8Array(out.buffer);
}
/** From the microphone's own rate to 16,000 a second, averaging what falls together so nothing whistles. */
export function resample(samples: Float32Array, from: number, to = 16_000): Float32Array {
  if (from === to) return samples;
  const step = from / to, out = new Float32Array(Math.floor(samples.length / step));
  for (let i = 0; i < out.length; i++) {
    const a = Math.floor(i * step), b = Math.max(a + 1, Math.floor((i + 1) * step)); let sum = 0;
    for (let k = a; k < b; k++) sum += samples[k];
    out[i] = sum / (b - a);
  }
  return out;
}
/** PCM bytes to samples. A chunk may end in the middle of a sample, so the odd byte is handed back. */
export function pcm(bytes: Uint8Array, left: number[] = []): { samples: Float32Array<ArrayBuffer>; left: number[] } {
  const all = left.length ? Uint8Array.from([...left, ...bytes]) : bytes, n = all.length >> 1, view = new DataView(all.buffer, all.byteOffset, n * 2);
  const samples = new Float32Array(n);
  for (let i = 0; i < n; i++) samples[i] = view.getInt16(i * 2, true) / 0x8000;
  return { samples, left: all.length % 2 ? [all[all.length - 1]] : [] };
}
/** Where the sound begins and ends, with a little air on both sides. A whole silence is left as it is. */
export function edges(samples: Float32Array, rate: number, air = 0.04): [from: number, to: number] {
  const loud = (v: number) => Math.abs(v) > 0.01, from = samples.findIndex(loud), to = samples.findLastIndex(loud), more = Math.round(air * rate);
  return from < 0 ? [0, samples.length] : [Math.max(0, from - more), Math.min(samples.length, to + 1 + more)];
}
/** Seconds of sound in a file that `wav` made. Null for every other kind of file, whatever it calls itself. */
export function secondsIn(file: Uint8Array, rate = 16_000): number | null {
  if (file.length < 46 || file.length % 2) return null;
  const own = wav(new Float32Array((file.length - 44) / 2), rate);
  for (let i = 0; i < 44; i++) if (file[i] !== own[i]) return null;
  return (file.length - 44) / 2 / rate;
}
