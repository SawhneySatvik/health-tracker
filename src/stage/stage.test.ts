import { readFileSync, readdirSync } from "node:fs";
import { SKIN_BONES, poseAt } from "@taal/body";
import { LIGHTS, readCard } from "@taal/cards";
import { describe, expect, it } from "vitest";
import { FIRST, SKINS, WEAR, hairOf } from "./looks";
import { bonesOf, known, lightOn } from "./parts";
import { mistaken, partsOf } from "./wrong";

const cards = readdirSync("content/moves").filter((f) => /^[a-z0-9_]+\.yaml$/.test(f)).map((f) => readCard(readFileSync(`content/moves/${f}`, "utf8"), f.slice(0, -5)));

describe("where the light falls", () => {
  it("knows every part the coach may light", () => expect(LIGHTS.filter((l) => !known(l))).toEqual([]));
  it.each(cards.map((c) => [c.id, c] as const))("knows every muscle on %s", (_, card) => {
    expect(card.moments.flatMap((m) => [...m.muscles.main, ...m.muscles.help]).filter((m) => !known(m))).toEqual([]);
  });
  it("lights the side that is meant", () => {
    const glow = lightOn({ left_leg: 1 }, new Float32Array(SKIN_BONES.length * 4));
    expect(glow[SKIN_BONES.indexOf("calf_l") * 4]).toBeGreaterThan(0.5);
    expect(glow[SKIN_BONES.indexOf("calf_r") * 4]).toBe(0);
  });
  it("gives the camera a bone for every part", () => { for (const l of LIGHTS) expect(bonesOf(l), l).not.toEqual([]); });
});

describe("a mistake, shown", () => {
  it.each(cards.flatMap((c) => c.mistakes.map((m) => [c.id, m.id, c] as const)))("%s, %s can be drawn and marked", (_, id, card) => {
    const wrong = mistaken(card, id), moment = card.mistakes.find((m) => m.id === id)!.moment, clock = { moment, through: 1, side: "right" as const };
    const a = poseAt(card, clock, FIRST.man), b = poseAt(wrong, clock, FIRST.man);
    // far enough from the right way that anyone can see it
    expect(Math.max(...Object.keys(a).map((k) => Math.hypot(...a[k].at.map((v, i) => v - b[k].at[i]))))).toBeGreaterThan(0.035);
    expect(partsOf(card, id).every(known)).toBe(true);
    expect(mistaken(card, id)).toBe(wrong);
  });
});

it("has the first two people in colours that exist", () => { for (const p of Object.values(FIRST)) { expect(SKINS[p.skin]).toBeDefined(); expect(WEAR[p.wear]).toBeDefined(); expect(hairOf(p.hair).colour).toHaveLength(3); } });
