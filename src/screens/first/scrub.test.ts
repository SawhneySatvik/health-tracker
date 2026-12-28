import { describe, expect, it } from "vitest";
import { atRest, between, follow, settle, shown, wanted } from "./scrub";

const all = [0, 1, 2, 3, 4, 5];
/** What is drawn at one place of the page. */
const at = (x: number) => { const { from, k } = between(x, 6); return all.map((i) => shown(i, from, k, x)); };

describe("scrolling the first page", () => {
  it("keeps each scene whole for a quarter of the way on both sides", () => {
    expect(between(0, 6)).toEqual({ from: 0, k: 0 });
    expect(between(0.25, 6).k).toBe(0);
    expect(between(1.05, 6)).toEqual({ from: 1, k: 0 });
    expect(between(0.75, 6)).toEqual({ from: 0, k: 1 });
    expect(between(2.5, 6).k).toBeCloseTo(0.5);
  });
  it("never runs past the last scene", () => {
    expect(between(5, 6)).toEqual({ from: 4, k: 1 });
    expect(between(9, 6)).toEqual({ from: 4, k: 1 });
    expect(between(-1, 6)).toEqual({ from: 0, k: 0 });
  });
  it("shows one headline at rest and none in between", () => {
    const titles = (x: number) => all.filter((i) => at(x)[i].title);
    expect(all.map((x) => titles(x))).toEqual([[0], [1], [2], [3], [4], [5]]);
    expect(titles(1.5)).toEqual([]);
  });
  it("moves the words with the first small scroll, and never makes them jump", () => {
    expect(at(0)[0].shift).toBeCloseTo(0);
    expect(at(0.05)[0].shift).toBeLessThan(-5);
    for (let x = 0; x < 5; x += 0.01) for (const i of all) {
      const a = at(x)[i], b = at(x + 0.01)[i];
      if (a.words > 0 && b.words > 0) expect(Math.abs(a.shift - b.shift)).toBeLessThan(3);
    }
  });
  it("is where the hand is within a fifth of a second", () => {
    let x = 0, seconds = 0;
    while (Math.abs(x - 1) > 0.05 && seconds < 5) { x = follow(x, 1, 1 / 60, false); seconds += 1 / 60; }
    expect(seconds).toBeLessThan(0.21);
  });
  it("reaches where the scroll is, and stops there", () => {
    let x = 0;
    for (let i = 0; i < 90; i++) x = follow(x, 1, 1 / 60, false);
    expect(x).toBe(1);
  });
  it("follows the same at 30 pictures a second as at 120", () => {
    const run = (fps: number) => { let x = 0; for (let i = 0; i < fps / 10; i++) x = follow(x, 1, 1 / fps, false); return x; };
    expect(run(30)).toBeCloseTo(run(120), 5);
  });
  it("skips ahead after a long jump", () => expect(follow(0, 5, 1 / 60, false)).toBe(4));
  it("never leaves half a scene on the screen when the hand stops", () => {
    for (let place = 0; place <= 5; place += 0.03) {
      expect(wanted(place, 0.1)).toBe(place);
      let x = place; for (let i = 0; i < 180; i++) x = settle(x, wanted(place, 1), 1 / 60);
      expect([0, 1]).toContain(between(x, 6).k);
      expect(Math.abs(x - place)).toBeLessThan(0.25);
    }
  });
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
