import { existsSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { film, FILMED, still } from "./places";

const size = (path: string) => { const file = new URL(`../../public${path}`, import.meta.url); return existsSync(file) ? statSync(file).size : null; };
const lights = ["night", "day"] as const;

describe("the places' files", () => {
  it("has a still under 60 KB for each place and light", () => {
    for (const p of FILMED) for (const l of lights) { expect(size(still(p, l)), still(p, l)).toBeGreaterThan(5000); expect(size(still(p, l)), still(p, l)).toBeLessThanOrEqual(60 * 1024); }
  });
  it("has the empty places and the lunge, which are only stills", () => {
    for (const p of ["shore", "hall", "lunge"] as const) for (const l of lights) { expect(size(still(p, l)), still(p, l)).toBeGreaterThan(5000); expect(film(p, l)).toBeNull(); }
    for (const l of lights) expect(size(still("lunge", l))).toBeLessThanOrEqual(60 * 1024);
  });
  it("has every film it names, each about a megabyte or less, and under 20 MB together", () => {
    const films = FILMED.flatMap((p) => lights.map((l) => film(p, l))).filter((f) => f !== null);
    const sizes = films.map((f) => { expect(size(f), f).not.toBeNull(); return size(f)!; });
    expect(films.length).toBe(12);
    expect(Math.max(...sizes)).toBeLessThan(1.05e6);
    expect(sizes.reduce((a, b) => a + b, 0)).toBeLessThan(20e6);
  });
});
