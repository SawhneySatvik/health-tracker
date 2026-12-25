import { readFileSync } from "node:fs";
import { parse, stringify } from "yaml";
import { describe, expect, it } from "vitest";
import { check, readCard } from "../src/index.ts";

const yaml = readFileSync(new URL("../../../content/moves/squat.yaml", import.meta.url), "utf8");
const good = readCard(yaml);
const broken = (change: (c: any) => void) => { const c = parse(yaml); change(c); return () => readCard(stringify(c), "squat"); };

describe("a card", () => {
  it("reads", () => { expect(good.id).toBe("squat"); expect(good.names.en).toBe("Squat"); });
  it.each([
    ["a joint that doesn't exist", (c: any) => { c.moments[1].pose.knee_twirl = 3; }, "moments.1.pose"],
    ["a cue that is too long", (c: any) => { c.say.go_down.action = "one two three four five six seven eight nine ten eleven twelve thirteen"; }, "say.go_down.action"],
    ["a question with no answer", (c: any) => { c.asks = c.asks.filter((a: any) => a.id !== "breathe"); }, "No answer to breathe"],
    ["a mistake in a moment that isn't there", (c: any) => { c.mistakes[0].moment = "jump"; }, "mistakes.0.moment"],
    ["a condition that is misspelt", (c: any) => { c.caution[0].who = "nee"; }, "caution.0.who"],
    ["an answer that shows something not on the card", (c: any) => { c.asks[0].show.moment = "leap"; }, "asks.0.show"],
    ["a pose outside its own range", (c: any) => { c.moments[1].range.knee_bend = [0, 50]; }, "moments.1.range.knee_bend"],
    ["a field nobody knows", (c: any) => { c.moments[1].colour = "red"; }, "moments.1"],
    ["a moment nobody can say", (c: any) => { delete c.say.bottom; }, "say.bottom"],
    ["a dumbbell move with no way to put it down", (c: any) => { c.group = "dumbbell"; }, "load"],
  ] as const)("refuses %s, and says where", (_, change, where) => { expect(broken(change)).toThrow(where); });
});

describe("what the coach may ask", () => {
  it.each([
    { do: "show", moment: "bottom", view: "side", light: "thigh_front" }, { do: "show_mistake", id: "knees_cave" },
    { do: "explain", moment: "go_down", style: "picture" }, { do: "ask", check: "heels_touch" },
    { do: "change", to: "sit_to_stand", why: "balance" }, { do: "nudge", what: "lower" }, { do: "hold" },
  ])("allows $do", (order) => expect(check(order, good)).toEqual({ ok: true, order }));
  it("says what is allowed when a name isn't on the card", () => {
    expect(check({ do: "show", moment: "leap" }, good)).toEqual({ ok: false, allowed: ["set_up", "go_down", "bottom", "drive_up", "stand_tall"] });
    expect(check({ do: "change", to: "backflip", why: "fun" }, good)).toMatchObject({ ok: false });
    expect(check({ do: "show", moment: "bottom", light: "tail" }, good)).toMatchObject({ ok: false });
  });
  it("refuses angles and unknown orders", () => {
    expect(check({ do: "show", moment: "bottom", knee_bend: 170 }, good).ok).toBe(false);
    expect(check({ do: "dance" }, good).ok).toBe(false);
    expect(check("hold", good).ok).toBe(false);
  });
});
