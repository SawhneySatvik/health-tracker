import { describe, expect, it } from "vitest";
import { atRest, between, follow, shown } from "./scrub";

describe("scrolling the first page", () => {
  it("holds each scene still around its middle", () => {
    expect(between(0, 6)).toEqual({ from: 0, k: 0 });
    expect(between(0.09, 6).k).toBe(0);
    expect(between(1.05, 6)).toEqual({ from: 1, k: 0 });
    expect(between(0.95, 6)).toEqual({ from: 0, k: 1 });
    expect(between(2.5, 6).k).toBeCloseTo(0.5);
  });
  it("never runs past the last scene", () => {
    expect(between(5, 6)).toEqual({ from: 4, k: 1 });
    expect(between(9, 6)).toEqual({ from: 4, k: 1 });
    expect(between(-1, 6)).toEqual({ from: 0, k: 0 });
  });
  it("shows one headline at rest and none in between", () => {
    const titles = (x: number) => { const { from, k } = between(x, 6); return [0, 1, 2, 3, 4, 5].filter((i) => shown(i, from, k).title); };
    expect([0, 1, 2, 3, 4, 5].map((x) => titles(x))).toEqual([[0], [1], [2], [3], [4], [5]]);
    expect(titles(1.5)).toEqual([]);
  });
  it("reaches where the scroll is, and stops there", () => {
    let x = 0;
    for (let i = 0; i < 60 * 4; i++) x = follow(x, 1, 1 / 60, false);
    expect(x).toBe(1);
  });
  it("takes at least a second for one scene, so the pixels can be seen", () => {
    let x = 0, frames = 0;
    while (x < 1 && frames < 1000) { x = follow(x, 1, 1 / 60, false); frames++; }
    expect(frames / 60).toBeGreaterThan(1);
    expect(frames / 60).toBeLessThan(3.5);
  });
  it("skips ahead after a long jump", () => expect(follow(0, 5, 1 / 60, false)).toBe(4));
  it("cuts from scene to scene when less movement is asked for", () => {
    expect(follow(0, 0.4, 1 / 60, true)).toBe(0);
    expect(follow(0, 0.6, 1 / 60, true)).toBe(1);
  });
  it("knows when a scene is at rest", () => {
    expect(atRest(2, 0)).toBe(2);
    expect(atRest(2, 1)).toBe(3);
    expect(atRest(2, 0.5)).toBe(-1);
  });
});
