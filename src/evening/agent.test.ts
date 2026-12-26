import { afterEach, expect, it, vi } from "vitest";
import { forAgent, keepQuiet, whyNot } from "./agent";

afterEach(() => vi.restoreAllMocks());
it("our server's no, in one word", () => { expect([whyNot("409 {}"), whyNot("401 {}"), whyNot("501 {}"), whyNot('429 {"error":"x","resting":"visitor"}'), whyNot('503 {"resting":"all"}'), whyNot("503 {}"), whyNot("")]).toEqual(["done", "out", "closed", "resting", "resting", "failed", "failed"]); });
it("the microphone's sound comes out at 16,000 a second, and hardly a sample is lost between the pieces", () => {
  for (const rate of [48_000, 44_100, 16_000]) { const make = forAgent(); let bytes = 0; for (let n = 0; n < 100; n++) bytes += make(new Float32Array(2048).fill(0.5), rate).length; expect(Math.abs(bytes / 2 - (204_800 * 16_000) / rate), String(rate)).toBeLessThan(0.0005 * (bytes / 2)); }
  expect([...new Int16Array(forAgent()(new Float32Array(6).fill(2), 48_000).buffer)]).toEqual([32767, 32767]);
});
it("the package's own lines stay out of the console, and everyone else's stay in", () => {
  const seen: unknown[] = []; for (const k of ["log", "warn", "error"] as const) vi.spyOn(console, k).mockImplementation((...a) => { seen.push(a[0]); });
  const was = console.log, again = keepQuiet(); console.log("[SDK] Got signed URL:", "wss://x?token=1"); console.warn("[SDK] Full message:", "{my words}"); console.error("Raw message:", {}); console.error("Failed to parse server message:", {}); console.log("ours"); console.error(new Error("ours too")); again(); expect(seen).toEqual(["ours", expect.any(Error)]); expect(console.log).toBe(was);
});
