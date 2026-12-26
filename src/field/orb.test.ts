import { expect, test } from "vitest";
import { orbState } from "./orb";

const box = { x: 10, y: 20, w: 300, h: 400 }, spot = { x: 160, y: 120, r: 60 };

test("the orb stays where it last was when its panel has left the page", () => {
  const state = orbState("night");
  expect(state.look().at.r).toBe(0);
  state.orb.place({ panel: () => box, spot: () => spot, body: () => box });
  state.look();
  state.orb.place(null);
  expect(state.look()).toMatchObject({ box, at: spot, body: box });
});

test("coming and going tells everyone who waits, even when it turns back half way", async () => {
  const state = orbState("night"), seen: number[] = [];
  state.orb.onMove((n) => seen.push(n));
  const here = state.orb.show(true);
  for (let i = 0; i < 30; i++) state.step(1 / 60, "night", false);
  const gone = state.orb.show(false);
  await here;
  for (let i = 0; i < 60; i++) state.step(1 / 60, "night", false);
  await gone;
  expect(state.orb.here).toBe(0);
  expect(Math.max(...seen)).toBeLessThan(0.5);
});
