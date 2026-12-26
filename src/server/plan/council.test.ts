import { LIBRARY, rowOf } from "@taal/rules";
import { RouterError } from "@taal/sarvam-router";
import { describe, expect, it, vi } from "vitest";
import { PlanAsk, PlanIdea, type Who } from "@/plan-turn.ts";
import { brief, choices, ideaOf, sentence, type Form } from "./brain.ts";
import { council, type Outside } from "./council.ts";

const line = (id: string, sets = 2, o: object = {}) => ({ kind: rowOf(id)!.pattern === "breath" ? "breath" as const : "move" as const, id, sets, at: "18:00", kept: false, ...o });
const ask = (o: Partial<PlanAsk> = {}, facts: Partial<PlanAsk["facts"]> = {}): PlanAsk => PlanAsk.parse({
  language: "en", about: "day", reasons: ["sleep", "goal"], food: "sprouts", small: ["sprouts", "curd_at_lunch", "fruit_a_day", "millet_roti"],
  facts: { goal: "stronger", used_to_it: true, minutes: 30, gate: "go", slept: 5.5, mood: null, pain: [], worked: [], days_active: 4, ...facts },
  days: [{ day: "2026-12-28", lines: [line("goblet_squat"), line("one_arm_row"), line("belly_breath", 1)], left: 5 }, { day: "2026-12-29", lines: [], left: 30 }, { day: "2026-12-30", lines: [line("goblet_squat"), line("floor_press")], left: 8 }],
  moves: ["goblet_squat", "sit_to_stand", "split_squat", "one_arm_row", "superman", "floor_press", "bird_dog", "glute_bridge"], breaths: ["belly_breath", "bhramari"], ...o,
});
const nothing: Form = { look: "fine", why: "none", do: "nothing", what: "none", to: "none", day: "today", say: "" };
const lighten: Form = { look: "x", why: "sleep", do: "lighten", what: "goblet_squat", to: "none", day: "today", say: "One set less of [what] is plenty after so little sleep." };
const who = (system: string) => /YOU ARE (\w+)/.exec(system)![1].toLowerCase() as Who;
/** Answers for each specialist and round. An error is thrown. */
const outside = (say: Partial<Record<Who, (Form | Error)[]>>) => { const asked: string[] = []; const out: Outside = { ask: vi.fn(async (p) => { const w = who(p.system), round = p.messages[0].content.startsWith("The others") ? 2 : 1, f = say[w]?.[round - 1] ?? nothing; asked.push(`${w} ${round}`); if (f instanceof Error) throw f; return { form: f, credits: 0.01 }; }) }; return { out, asked }; };
const idea = (f: Form, w: Who, a = ask()) => ideaOf(f, w, a, choices(w, a)!, 1);

describe("what a specialist can say at all", () => {
  it("offers only what is there to change, and only reasons that are so", () => {
    const h = choices("health", ask())!; expect(h.why).toEqual(["sleep"]); expect(h.what).toEqual(["goblet_squat", "one_arm_row"]); expect(h.does).toEqual(["lighten", "shift"]);
    expect(choices("health", ask({ reasons: ["goal"] }))).toBeNull(); expect(choices("move", ask({ reasons: ["goal"] }))).toBeNull();
    // Protein is there already, so Food has nothing to do. For someone who needs fibre it does.
    expect(choices("food", ask())).toBeNull(); expect(choices("food", ask({}, { goal: "manage" }))).toMatchObject({ does: ["swap"], to: ["fruit_a_day", "millet_roti"] });
  });
  it("never offers what the person asked for", () => {
    const a = ask({ days: [{ day: "2026-12-28", lines: [line("goblet_squat", 2, { kept: true })], left: 5 }] }); expect(choices("health", a)).toBeNull(); expect(choices("move", a)).toBeNull();
    const both = ask({ days: [{ day: "2026-12-28", lines: [line("goblet_squat", 2, { kept: true }), line("one_arm_row")], left: 5 }] }); expect(choices("health", both)!.what).toEqual(["one_arm_row"]); expect(idea(lighten, "health", both)).toBeNull();
  });
  it("lets the pain decide which movements it is about", () => {
    const a = ask({ reasons: ["pain", "goal"] }, { slept: null, pain: ["knee"] }); expect(choices("health", a)!.what).toEqual(["goblet_squat"]);
    expect(idea({ ...lighten, why: "pain", what: "one_arm_row" }, "health", a)).toBeNull(); expect(idea({ ...lighten, why: "pain" }, "health", a)?.change).toEqual({ on: "move", do: "lighten", what: "goblet_squat" });
  });
  it("has every id, day and reason of the form in a fixed list", () => {
    for (const w of ["health", "move", "food"] as const) {
      const a = w === "food" ? ask({}, { goal: "lose" }) : ask(), { schema } = brief(w, a, choices(w, a)!) as unknown as { schema: { properties: Record<string, { enum?: string[] }>; required: string[] } };
      expect(Object.entries(schema.properties).filter(([, v]) => !v.enum).map(([k]) => k).filter((k) => !["look", "say"].includes(k))).toEqual([]); expect(schema.required).toEqual(Object.keys(schema.properties));
    }
  });
});

describe("Mind", () => {
  it("lightens a day only for a low mood, and brings breathing only where there is none", () => {
    expect(choices("mind", ask())).toBeNull(); const low = ask({ reasons: ["mood", "goal"] }, { slept: null, mood: "low" }); expect(choices("mind", low)).toMatchObject({ does: ["lighten"], why: ["mood"] });
    expect(idea({ ...lighten, why: "mood", say: "" }, "mind", low)).toMatchObject({ change: { do: "lighten" }, words: "One set less of [what] is enough, to keep today light." });
    const bare = ask({ days: [{ day: "2026-12-28", lines: [line("goblet_squat", 1)], left: 5 }] }); expect(idea({ ...nothing, why: "sleep", do: "add", to: "bhramari" }, "mind", bare)?.change).toEqual({ on: "breath", do: "add", what: "bhramari" });
  });
});

describe("an idea, once it is read", () => {
  it("is refused when any part of it wasn't offered", () => {
    expect(idea(lighten, "health")).toMatchObject({ from: "health", why: "sleep", words: "One set less of [what] is plenty after so little sleep." });
    for (const bad of [{ why: "pain" }, { why: "none" }, { what: "burpee" }, { what: "none" }, { day: "friday" }, { do: "remove" }, { do: "add", to: "bird_dog" }, { do: "shift", to_day: "today" }, { do: "shift", to_day: "none" }]) expect(idea({ ...lighten, ...bad }, "health"), JSON.stringify(bad)).toBeNull();
  });
  it("does nothing harder, and stays with the same part, when the reason is to do less", () => {
    const swap = (to: string) => idea({ ...lighten, do: "swap", to, say: "" }, "move")?.change; expect(swap("sit_to_stand")).toEqual({ on: "move", do: "swap", what: "goblet_squat", to: "sit_to_stand" }); expect(swap("split_squat")).toBeUndefined(); expect(swap("superman")).toBeUndefined();
  });
  it("adds only for a part that has no day, on a day with time", () => {
    const a = ask({ about: "week", reasons: ["goal"] }, { slept: null }), add = (to: string, day: string) => idea({ ...nothing, why: "goal", do: "add", to, day }, "move", a)?.change;
    expect(add("bird_dog", "tomorrow")).toEqual({ on: "move", do: "add", what: "bird_dog" }); expect(add("superman", "tomorrow")).toBeUndefined(); expect(add("split_squat", "tomorrow")).toBeUndefined();
    expect(idea({ ...nothing, why: "goal", do: "add", to: "bird_dog", day: "today" }, "move", { ...a, days: [{ ...a.days[0], left: 1 }, ...a.days.slice(1)] })).toBeNull();
    // Called an addition, meant as a swap.
    expect(idea({ ...nothing, why: "goal", do: "add", what: "goblet_squat", to: "bird_dog", day: "today" }, "move", a)?.change).toEqual({ on: "move", do: "swap", what: "goblet_squat", to: "bird_dog" });
  });
  it("tells a food change in the words of our own table", () => { const a = ask({ language: "hi" }, { goal: "manage" }), i = idea({ look: "", to: "fruit_a_day" }, "food", a)!; expect(i.change).toEqual({ on: "meal", do: "swap", what: "sprouts", to: "fruit_a_day" }); expect(i.words).toMatch(/फल/); expect(idea({ look: "", to: "curd_at_lunch" }, "food", a)).toBeNull(); });
});

describe("the sentence", () => {
  const less = { do: "lighten" as const, what: "goblet_squat" }, en = (s: string, a = ask()) => sentence(s, less, "sleep", a);
  it("keeps the names out, so that the page can put in the right ones", () => { expect(en("One set less of [goblet_squat] is enough after a short night.")).toBe("One set less of [what] is enough after a short night."); expect(en("One set less of goblet squat is enough after a short night.")).toBe("One set less of [what] is enough after a short night."); });
  it("is thrown away when it says what it shouldn't", () => {
    for (const bad of ["", "...", "[what] ...", "Take it easy.", "One set less of [what], your knee hurts.", "One set less of [what] burns 200 kcal.", "One set less of [what], and eat less tonight.", "One set less of [what], do it on Thursday.", "[what] instead of [to] after a short night.", "One set less of [what], try bird dog.", "One set less of [what], because the person slept badly.", "I made [what] lighter after a short night.".replace("I made", "It is done:"), "[what] [why]"]) expect(en(bad), bad).toBe("");
    const hi = ask({ language: "hi" }); expect(sentence("[what] का एक सेट कम रखिए, sleep कम थी।", less, "sleep", hi)).toBe(""); expect(sentence("नींद कम हुई है, तो [what] का एक सेट कम रखिए।", less, "sleep", hi)).toBe("नींद कम हुई है, तो [what] का एक सेट कम रखिए।");
  });
  it("is one of ours then, and ours pass the same test", () => {
    for (const language of ["en", "hi"] as const) for (const why of ["sleep", "pain", "worked"] as const) for (const f of [lighten, { ...lighten, do: "shift", to_day: "tomorrow" }] as Form[]) {
      const a = ask({ language, reasons: [why, "goal"] }, { pain: ["knee"], worked: ["thigh_front"] }), i = idea({ ...f, why, say: "..." }, "health", a); if (f.do === "shift" && why === "pain") { expect(i).toBeNull(); continue; }
      expect(PlanIdea.safeParse(i).success).toBe(true); expect(i!.words).toMatch(/\[what\]/); expect(sentence(i!.words, i!.change as never, why, a)).toBe(i!.words);
    }
  });
});

describe("two rounds", () => {
  it("asks side by side, then lets each read the others once", async () => {
    const { out, asked } = outside({ health: [lighten, lighten], move: [{ ...lighten, do: "swap", to: "sit_to_stand" }, nothing] }), r = await council(ask(), out);
    expect(asked.sort()).toEqual(["health 1", "health 2", "move 1", "move 2"]); expect(r.ideas.map((i) => [i.from, i.round, i.change.do])).toEqual([["health", 1, "lighten"]]); expect(r.credits).toBeCloseTo(0.04);
  });
  it("asks nobody twice when nobody else had an idea, and nobody at all on an ordinary day", async () => {
    const one = outside({ health: [lighten] }); expect((await council(ask(), one.out)).ideas).toHaveLength(1); expect(one.asked.sort()).toEqual(["health 1", "move 1", "move 2"]);
    const none = outside({}); expect(await council(ask({ reasons: ["goal"] }, { slept: 8 }), none.out)).toEqual({ ideas: [], credits: 0 }); expect(none.asked).toEqual([]);
  });
  it("carries an objection along with its reason, unless the idea was changed", async () => {
    const against = { ...nothing, against: "move", against_why: "sleep" }, swap = { ...lighten, do: "swap", to: "sit_to_stand" };
    expect((await council(ask(), outside({ health: [nothing, against], move: [swap] }).out)).ideas[0].against).toEqual([{ by: "health", why: "sleep" }]);
    expect((await council(ask(), outside({ health: [lighten, { ...lighten, ...against, do: "lighten", what: "goblet_squat" }], move: [swap, { ...swap, do: "lighten", what: "one_arm_row" }] }).out)).ideas.find((i) => i.from === "move")).toMatchObject({ round: 2, against: [] });
  });
  it("goes on without whoever fails, and keeps what they said before", async () => {
    expect((await council(ask(), outside({ health: [lighten], move: [new Error("x")] }).out)).ideas.map((i) => i.from)).toEqual(["health"]);
    expect((await council(ask(), outside({ health: [lighten, new Error("x")], move: [{ ...lighten, do: "swap", to: "sit_to_stand" }, new Error("x")] }).out)).ideas.map((i) => [i.from, i.round])).toEqual([["health", 1], ["move", 1]]);
  });
  it("says so when all of them fail", async () => { const e = new RouterError("cap_reached", "x", { limit: "day" }); await expect(council(ask(), outside({ health: [e], move: [e] }).out)).rejects.toBe(e); });
  it("is over in time, even when one never answers", async () => {
    const slow: Outside = { ask: (p) => (who(p.system) === "move" ? new Promise(() => {}) : Promise.resolve({ form: lighten, credits: 0 })) }, start = Date.now(), r = await council(ask(), slow, { all: 1_000 });
    expect(r.ideas.map((i) => i.from)).toEqual(["health"]); expect(Date.now() - start).toBeLessThan(1_000);
  });
});
it("knows every movement there is", () => expect(Object.keys(LIBRARY).every((id) => PlanAsk.shape.moves.safeParse([id]).success)).toBe(true));
