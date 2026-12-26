import { describe, expect, it } from "vitest";
import { card as load } from "@/server/cards.ts";
import { Player, type Tick } from "./player.ts";

const card = load("squat")!;
const play = (o: Partial<ConstructorParameters<typeof Player>[0]> = {}) => { const ticks: Tick[] = []; const p = new Player({ card, reps: 3, sets: 2, rest: 5, ...o }, (t) => ticks.push(t)); return { p, ticks }; };
/** Runs at 50 frames a second until `until` or the time is up. */
const run = (p: Player, seconds: number, until: () => boolean = () => false) => { for (let i = 0; i < seconds * 50 && !until(); i++) p.step(20); };

describe("the player", () => {
  it("gets ready once, then goes round the reps, rests, and ends", () => {
    const { p, ticks } = play(); p.start(); run(p, 120);
    expect(p.frame.phase).toBe("done");
    expect(ticks.filter((t) => t.tick === "rep")).toHaveLength(6);
    expect(ticks.filter((t) => t.tick === "moment" && t.moment === "set_up")).toHaveLength(1);
    expect(ticks.filter((t) => t.tick === "rest")).toEqual([{ tick: "rest", seconds: 5 }]);
    expect(ticks.at(-1)).toEqual({ tick: "all_done" });
  });
  it("stamps what the body is showing", () => {
    const { p } = play(); p.start(); run(p, 30, () => p.frame.clock.moment === "bottom"); p.hold();
    expect(p.now(5)).toMatchObject({ move: "squat", moment: "bottom", rep: 1, holding: true, at: 5 });
  });
  it("holds still while held", () => { const { p } = play(); p.start(); run(p, 4); p.hold(); const f = p.frame; run(p, 5); expect(p.frame).toEqual(f); });
  it("shows a moment without counting a rep, then waits, then carries on with the same rep", () => {
    const { p, ticks } = play(); p.start(); run(p, 60, () => p.frame.rep === 2); p.obey({ do: "show", moment: "bottom", view: "side", light: "knees", speed: "slow" });
    expect(p.frame).toMatchObject({ view: "side", light: "knees" });
    const reps = ticks.filter((t) => t.tick === "rep").length; run(p, 30);
    expect(p.frame.phase).toBe("held"); expect(ticks.filter((t) => t.tick === "rep")).toHaveLength(reps); expect(p.frame.rep).toBe(2);
    p.obey({ do: "carry_on" }); expect(p.frame).toMatchObject({ phase: "moving", rep: 2, light: null }); expect(p.frame.clock.moment).toBe("go_down");
  });
  it("shows the wrong way, then the right way, then waits", () => {
    const { p } = play(); p.start(); p.obey({ do: "show_mistake", id: "knees_cave" });
    expect(p.frame).toMatchObject({ mistake: "knees_cave", view: "front" }); run(p, 3.2); expect(p.frame.mistake).toBeNull(); run(p, 3); expect(p.frame.phase).toBe("held");
  });
  it("nudges inside the card's range, and never past it", () => {
    const { p } = play(), knee = card.moments.find((m) => m.id === "bottom")!.pose.knee_bend!; for (let i = 0; i < 30; i++) p.obey({ do: "nudge", what: "lower" });
    expect(knee + p.frame.range.knee_bend).toBeLessThanOrEqual(115); for (let i = 0; i < 60; i++) p.obey({ do: "nudge", what: "higher" });
    expect(knee + p.frame.range.knee_bend).toBeGreaterThanOrEqual(45);
  });
  it("holds a moment for as long as the coach is still talking", () => {
    const { p } = play(); let talking = true; p.wait = () => talking; p.start(); run(p, 20); expect(p.frame.clock).toMatchObject({ moment: "set_up", through: 1 });
    talking = false; run(p, 0.2); expect(p.frame.clock.moment).toBe("go_down");
  });
  it("carries on from exactly where it was after a false alarm, even in the middle of showing something", () => {
    const { p, ticks } = play(); p.obey({ do: "show", moment: "set_up", loop: "whole" }); run(p, 4); const before = p.frame.clock; p.hold(); run(p, 5); p.resume();
    expect(p.frame).toMatchObject({ phase: "moving", showing: true, clock: before }); run(p, 60);
    expect(p.frame).toMatchObject({ phase: "held", showing: false }); expect(ticks.filter((t) => t.tick === "shown")).toHaveLength(1); expect(ticks.some((t) => t.tick === "rep")).toBe(false);
  });
  it("goes slower and faster one step at a time, within reason", () => { const { p } = play(); p.pace("slower"); expect(p.frame.speed).toBe(0.75); for (let i = 0; i < 9; i++) p.pace("slower"); expect(p.frame.speed).toBe(0.4); for (let i = 0; i < 9; i++) p.pace("faster"); expect(p.frame.speed).toBe(1.25); });
  it("doesn't run away after the tab slept", () => { const { p } = play(); p.start(); p.step(60_000); expect(p.frame.clock).toMatchObject({ moment: "set_up" }); expect(p.frame.clock.through).toBeLessThan(0.2); });
  it("does one side, then the other, when the card says so", () => {
    const { p, ticks } = play({ card: { ...card, sides: "one_then_other" }, sets: 1, reps: 2 }); p.start(); expect(p.frame.clock.side).toBe("right");
    run(p, 60, () => p.frame.clock.side === "left"); expect(p.frame.rep).toBe(1); run(p, 60); expect(ticks.filter((t) => t.tick === "rep")).toHaveLength(4);
  });
});
