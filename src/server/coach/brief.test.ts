import { readFileSync } from "node:fs";
import { readCard } from "@taal/cards";
import { describe, expect, it } from "vitest";
import { about, choices, HOW, system, trim, type Brief } from "./brief.ts";

const card = readCard(readFileSync("content/moves/squat.yaml", "utf8"));
/** A careful guess: Indian scripts take about one token for every two letters. */
const tokens = (s: string) => Math.ceil([...s].reduce((n, c) => n + (c.charCodeAt(0) < 128 ? 0.27 : 0.6), 0));
const brief = (o: Partial<Brief> = {}): Brief => ({ card, now: { move: "squat", moment: "bottom", through: 0.5, rep: 3, side: "both", view: "three_quarter", speed: 1, holding: true, at: 0 }, reps: 8, tried: ["bottom:action"], language: "hi", careful: ["left knee pain since Tuesday"], facts: [], today: [], said: [], ...o });

describe("the brief", () => {
  it("stays small, even when everything is full", () => {
    const full = brief({ name: "Meena", goal: "climb stairs without pain", facts: Array(30).fill("likes to train before the children wake up, in the front room"), today: Array(6).fill("slept 6 hours; breakfast poha; 2 sets done"), note: "word ".repeat(120) });
    expect(tokens(HOW)).toBeLessThan(2700);
    expect(tokens(trim(card))).toBeLessThan(1900);
    expect(tokens(system(full, "ending"))).toBeLessThan(9000);
  });
  it("says what the body is showing, and what here means", () => {
    expect(about(brief())).toContain('"Here" means bottom');
    expect(about(brief())).toContain("held still in bottom");
    expect(about(brief({ now: null }))).toContain("No movement is showing");
  });
  it("puts what never changes first", () => expect(system(brief(), "END").startsWith(HOW)).toBe(true));
  it("lets the model name only what is on the card", () => {
    expect(choices(card).show.properties.moment).toMatchObject({ enum: ["set_up", "go_down", "bottom", "drive_up", "stand_tall"] });
    expect(choices(card).change.properties.to).toMatchObject({ enum: ["sit_to_stand", "goblet_squat", "split_squat", "glute_bridge", "wall_sit"] });
    expect(JSON.stringify(choices(card))).not.toMatch(/degree|knee_bend/);
  });
});
