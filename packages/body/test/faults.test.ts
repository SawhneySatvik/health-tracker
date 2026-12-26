// The finished squat passes all eleven checks. Then each check is given a card made wrong on purpose, and must catch it.
import { describe, expect, it } from "vitest";
import type { Card } from "@taal/cards";
import { faults } from "../src/faults.ts";
import { ALL, FEET, LEFT_FOOT, made, on, squat } from "./cards.ts";
import { PEOPLE } from "./people.ts";

const person = PEOPLE.average_woman;
const caught = (card: Card, check: number, who = person) => faults(card, who).filter((f) => f.check === check);
const changed = (change: (c: Card) => void) => { const c = squat(); change(c); return c; };
const STILL = { arm_up: 8, arm_round: 60 };

describe.each(Object.entries(PEOPLE))("%s", (_, who) => {
  it("does a clean squat", () => expect(faults(squat(), who)).toEqual([]));
  it.each(Object.entries(ALL))("does a clean %s", (_, card) => expect(faults(card(), who)).toEqual([]));
});

describe("each check catches its own mistake", () => {
  it("1. a joint past its limit", () => {
    const [f] = caught(changed((c) => { c.moments[2].pose.elbow_bend = 170; }), 1);
    expect(f).toMatchObject({ moment: "bottom", by: 15 });
    expect(f.what).toContain("elbow_bend");
  });
  it("1. a foot that can only lie flat by twisting the ankle", () => {
    const wide = made([{ id: "a", pose: { ...STILL, hip_out: 55 }, contacts: FEET }]);
    expect(caught(wide, 1).map((f) => f.what).join()).toMatch(/foot tips/);
  });
  it("2. a hand that is said to be on the floor, and can't be", () => {
    const card = made([{ id: "a", pose: STILL, contacts: [...FEET, ...on("floor", "hand")] }, { id: "b", pose: STILL, contacts: [...FEET, ...on("floor", "hand")] }]);
    expect(caught(card, 2).map((f) => f.what).join()).toMatch(/cm (off|into) the floor/);
  });
  it("2. feet that would have to slide", () => {
    // On the wall the hips go straight down, so with the same feet they can't also go this deep.
    const card = made([{ id: "a", pose: { hip_bend: 20, knee_bend: 20 }, contacts: [...FEET, ...on("wall", "back", "shoulders")] }, { id: "b", pose: { root_pitch: 60, hip_bend: 130, knee_bend: 20, low_back_bend: 45 }, contacts: [...FEET, ...on("wall", "back", "shoulders")] }]);
    expect(caught(card, 2).length).toBeGreaterThan(0);
  });
  it("3. a hand through the floor", () => {
    const card = made([{ id: "a", pose: { root_pitch: 80, hip_bend: 130, knee_bend: 90, ankle_up: 30, low_back_bend: 20, arm_up: 80 }, contacts: FEET }]);
    expect(caught(card, 3).map((f) => f.what).join()).toMatch(/into the floor/);
  });
  it("3. a seat below the chair", () => {
    const card = made([{ id: "a", pose: { hip_bend: 95, knee_bend: 100, root_pitch: 20, ankle_up: 25 }, contacts: [...FEET, ...on("chair", "hip")] }, { id: "b", pose: { root_pitch: 40, hip_bend: 135, knee_bend: 130, ankle_up: 35 }, contacts: FEET }]);
    expect(caught(card, 3).map((f) => f.what).join()).toMatch(/into the chair/);
  });
  it("4. a forearm through the belly", () => {
    const across = changed((c) => { Object.assign(c.moments[4].pose, { arm_up: 5, arm_round: 0, arm_turn: -90, elbow_bend: 100 }); });
    expect(caught(across, 4).map((f) => f.what).join()).toMatch(/forearm goes \d+ cm into the trunk/);
  });
  it("5. a weight nothing can hold", () => {
    const planche = made([{ id: "a", pose: { root_pitch: 80, arm_up: 80, wrist_bend: -80 }, contacts: on("floor", "hand") }]);
    expect(caught(planche, 5)[0].what).toMatch(/weight is \d+ cm outside what holds it, backwards/);
  });
  it("5 and 9. a pose that only stands up because the body had to change it", () => {
    // Bolt upright with level thighs, and no chair: the body leans until it can stand, and says so.
    const card = made([{ id: "a", pose: { ...STILL, hip_bend: 90, knee_bend: 90 }, contacts: FEET }]);
    expect([...caught(card, 5), ...caught(card, 9)].length).toBeGreaterThan(0);
  });
  it("6. sides that should match and don't", () => {
    expect(caught(changed((c) => { c.moments[2].pose.arm_up_l = 40; }), 6)[0].what).toMatch(/two sides differ/);
  });
  it("6. sides that should swap and are the same", () => {
    expect(caught(changed((c) => { c.sides = "one_then_other"; }), 6)[0].what).toMatch(/both sides do the same/);
  });
  it("7. an end that doesn't meet the start", () => {
    const [f] = caught(changed((c) => { c.moments[4].pose.arm_up = 90; }), 7);
    expect(f).toMatchObject({ moment: "stand_tall" });
  });
  it("8. a joint that jumps", () => {
    expect(caught(changed((c) => { c.moments[1].seconds = 0.15; }), 8).map((f) => f.what).join()).toMatch(/calf_. turns at \d+ degrees a second/);
  });
  it("9. words the body doesn't do", () => {
    const [f] = caught(changed((c) => { for (const i of [1, 2]) Object.assign(c.moments[i].pose, { root_pitch: 30, hip_bend: 104, knee_bend: 98, ankle_up: 24 }); }), 9);
    expect(f).toMatchObject({ moment: "bottom" });
    expect(f.what).toMatch(/thighs level is \d+ degrees off/);
    expect(caught(changed((c) => { c.say.stand_tall.inside = "Keep both elbows at a right angle."; }), 9)[0].what).toMatch(/elbow/);
  });
  it("9. and lets a hedge through", () => {
    expect(caught(changed((c) => { c.say.drive_up.inside = "Don't lock: straight legs only if easy."; }), 9)).toEqual([]);
  });
  it("10. a weight in an open hand, and one inside the leg", () => {
    expect(caught({ ...ALL.row(), moments: ALL.row().moments.map((m) => ({ ...m, hands: "open" as const })) }, 10)[0].what).toMatch(/hand is open/);
    const near = ALL.row(); for (const m of near.moments) Object.assign(m.pose, { root_pitch: 0, hip_bend: 0, knee_bend: 0, ankle_up: 0, neck_bend: 0, arm_up: 0, arm_round: 0, elbow_bend: 0 });
    expect(caught(near, 10).map((f) => f.what).join()).toMatch(/into the (leg|trunk)/);
  });
  it("11. a question with no answer, or nothing to show", () => {
    expect(caught(changed((c) => { c.asks = c.asks.filter((a) => a.id !== "breathe"); }), 11)[0].what).toBe("No answer to breathe");
    expect(caught(changed((c) => { c.asks[0].show = { do: "show", moment: "gone" }; }), 11)[0].what).toMatch(/Nothing to show/);
  });
  it("names the moment, how far through it is, and by how much", () => {
    for (const f of faults(made([{ id: "a", pose: { hip_bend: 90, arm_up: 90 }, contacts: LEFT_FOOT }]), person)) expect(f).toEqual({ check: expect.any(Number), moment: "a", through: expect.any(Number), what: expect.any(String), by: expect.any(Number) });
  });
});
