import { describe, expect, it } from "vitest";
import { isEcho } from "./echo.ts";
import { edges, pcm, resample, secondsIn, wav } from "./wav.ts";

describe("sound", () => {
  it("makes a WAV that says what it is", () => { const w = wav(new Float32Array([0, 1, -1])); expect(new TextDecoder().decode(w.slice(0, 4))).toBe("RIFF"); expect(w.length).toBe(50); expect(new DataView(w.buffer).getInt16(46, true)).toBe(32767); });
  it("brings 48,000 down to 16,000 without changing the pitch", () => {
    const tone = Float32Array.from({ length: 48_000 }, (_, i) => Math.sin((i / 48_000) * 440 * 2 * Math.PI)), out = resample(tone, 48_000);
    const crossings = out.reduce((n, v, i) => n + (i && out[i - 1] < 0 && v >= 0 ? 1 : 0), 0);
    expect(out.length).toBe(16_000); expect(Math.abs(crossings - 440)).toBeLessThan(3);
  });
  it("knows how long its own files are, and knows no others", () => {
    const own = wav(new Float32Array(16_000 * 9)); expect(secondsIn(own)).toBe(9); expect(secondsIn(own.slice(0, -2))).toBeNull(); expect(secondsIn(own.slice(0, -1))).toBeNull();
    for (const other of [wav(new Float32Array(16_000), 8_000), new Uint8Array(32_044), own.slice(0, 44), new Uint8Array(0)]) expect(secondsIn(other)).toBeNull();
  });
  it("finds where the sound is between two silences", () => {
    const s = new Float32Array(3_000); s.fill(0.2, 1_000, 2_000); expect(edges(s, 1_000)).toEqual([960, 2_040]); expect(edges(s.slice(1_000, 2_000), 1_000)).toEqual([0, 1_000]); expect(edges(new Float32Array(50), 1_000)).toEqual([0, 50]);
  });
  it("joins samples that were cut in half between two pieces", () => {
    const whole = Uint8Array.from([1, 2, 3, 4, 5, 6]), a = pcm(whole.slice(0, 3)), b = pcm(whole.slice(3), a.left);
    expect([...a.samples, ...b.samples]).toEqual([...pcm(whole).samples]); expect(b.left).toEqual([]);
  });
});
describe("echo", () => {
  const saying = "Hips back, bend both knees, go down for three.";
  it("knows its own voice coming back", () => { expect(isEcho("hips back bend both knees", saying)).toBe(true); expect(isEcho("bend both knees go down", saying)).toBe(true); });
  it("keeps what a person says, even over the coach", () => { expect(isEcho("which knee goes first", saying)).toBe(false); expect(isEcho("stop", saying)).toBe(false); expect(isEcho("wait, both knees?", saying)).toBe(false); expect(isEcho("anything", "")).toBe(false); });
});
