import { readFileSync, readdirSync } from "node:fs";
import { SKIN_BONES } from "@taal/body";
import { readCard } from "@taal/cards";
import { describe, expect, it } from "vitest";
import { known, lightOn } from "./parts";
import { WORKS, workingPart } from "./working";

const cards = readdirSync("content/moves").filter((f) => /^[a-z0-9_]+\.yaml$/.test(f)).map((f) => readCard(readFileSync(`content/moves/${f}`, "utf8"), f.slice(0, -5))), card = (id: string) => cards.find((c) => c.id === id)!;
const LIMB = /^(thigh|buttocks|calf|shin|hips|feet|arm|forearm|shoulders)/;
/** Done with one side at a time, but these parts work on both, or it is the middle that works. Each was looked at. */
const BOTH = { bicycle_crunch: "belly", dead_bug: "belly", easy_seat: "back", farmers_walk: "a weight in each hand", neck_side_stretch: "neck", russian_twist: "belly", side_bend: "side", side_plank: "side" };
/** Which limbs light, as `l` and `r`, for the first muscle of a moment. */
const lit = (id: string, moment: string, side: "left" | "right" | "both", muscle = card(id).moments.find((m) => m.id === moment)!.muscles.main.find((m) => LIMB.test(m))!) => {
  const out = lightOn({ [workingPart(card(id), moment, side, muscle)]: 1 }, new Float32Array(SKIN_BONES.length * 4)); return [...new Set(SKIN_BONES.flatMap((b, i) => (out[i * 4] > 0 && /_[lr]$/.test(b) ? [b.slice(-1)] : [])))].sort().join("");
};

describe("the side that works", () => {
  it("is written down for every movement done with one side at a time", () => {
    for (const c of cards.filter((c) => c.sides !== "both" && c.moments.some((m) => m.muscles.main.some((x) => LIMB.test(x))))) expect(c.id in WORKS || c.id in BOTH, c.id).toBe(true);
  });
  it("names only movements, moments and muscles that there are", () => {
    for (const [id, all] of Object.entries(WORKS)) { const c = card(id); expect(c.sides, id).not.toBe("both"); for (const m of Object.keys(all)) if (m !== "*") expect(c.moments.map((x) => x.id), id).toContain(m); }
    for (const c of cards) for (const m of c.moments) for (const x of m.muscles.main) for (const s of ["left", "right", "both"] as const) expect(known(workingPart(c, m.id, s, x)), `${c.id} ${x}`).toBe(true);
  });
  it("lights the lifted leg of a donkey kick, the standing leg of a deadlift and the front leg of a lunge, and changes over with the side", () => {
    expect([lit("donkey_kick", "top", "left"), lit("donkey_kick", "top", "right"), lit("donkey_kick", "top", "both")]).toEqual(["l", "r", "l"]);
    expect([lit("one_leg_deadlift", "bottom", "left"), lit("forward_lunge", "go_down", "left"), lit("forward_lunge", "go_down", "right"), lit("tree", "stay", "left"), lit("bird_dog", "reach", "left")]).toEqual(["l", "l", "r", "r", "r"]);
    expect(lit("skater_hop", "land", "left")).toBe("r"); expect(lit("side_lunge", "bottom", "left", "thigh_inner")).toBe("r");
  });
  it("lights both where both work, and leaves a side that was asked for alone", () => {
    expect([lit("squat", "bottom", "both"), lit("step_up", "tall", "left"), lit("warrior_two", "set_up", "left")]).toEqual(["lr", "lr", "lr"]); expect(workingPart(card("donkey_kick"), "top", "left", "right:knees")).toBe("right:knees");
  });
  // The leg that is lit really is the one that is up, or down: read from the feet of the poses.
  it.each([["donkey_kick", "top", "off"], ["fire_hydrant", "top", "off"], ["high_knees", "knee_up", "off"], ["leg_swings", "swing_front", "off"], ["one_leg_calf_raise", "top", "on"], ["one_leg_balance", "stay", "on"], ["tree", "stay", "on"], ["one_leg_bridge", "top", "on"], ["knee_drive_step_up", "hold", "on"]] as const)("%s, %s: the lit leg is %s the ground", (id, moment, where) => {
    const m = card(id).moments.find((x) => x.id === moment)!, down = m.contacts.filter((c) => ["heel", "ball", "shin"].includes(c.part)).map((c) => c.side?.[0]); expect(down.length).toBeGreaterThan(0); expect(down.includes(lit(id, moment, "left"))).toBe(where === "on");
  });
});
