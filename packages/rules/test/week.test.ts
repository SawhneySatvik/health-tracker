import { addDays, type Entry } from "@taal/store";
import { describe, expect, it } from "vitest";
import { allowed, canDo, change, conditionsOf, decide, dishAllowed, factsOf, forToday, growth, isGentle, JUMPS, LIBRARY, mainOf, makeWeek, NO_JUMPS_WITH, minutesFor, nextDose, noFacts, readDose, rowOf, sessionsOf, writeDose, type Concern, type Facts, type Idea, type Item, type Medicine, type Person, type PlanChange, type Session, type Setup } from "../src/index.ts";
import { cards, shelf } from "./shelf.ts";

const START = "2026-12-28", card = (id: string) => cards.find((c) => c.id === id)!;
const setup = (o: Partial<Setup> = {}): Setup => ({ goal: "move", days: 3, minutes: 30, place: "home", kit: [], food_type: "veg", screen: [false, false, false, false, false, false, false, false], doctor_agreed: false, height_cm: 165, weight_kg: 65, sex: "woman", time_zone: "Asia/Kolkata", meal_times: null, ...o });
const person = (o: { setup?: Partial<Setup>; concerns?: Concern[]; medicines?: Medicine[]; facts?: Partial<Facts>; age?: number } = {}): Person => {
  const base = { setup: setup(o.setup), concerns: o.concerns ?? [], medicines: o.medicines ?? [], marks: o.facts?.marks ?? [], age: o.age ?? 30 };
  return { ...base, facts: { ...factsOf(base, [], new Date(`${START}T06:00:00Z`), card), ...o.facts } };
};
const med = (name: string, times = ["08:00"]): Medicine => ({ name, ingredient: "", times, food: "any", active: true });
const moves = (items: Item[], day?: string) => items.filter((i) => i.kind === "move" && (!day || i.day === day)).map((i) => readDose(i.what)!);

/** Everything that must hold for any plan at all. */
function sound(items: Item[], who: Person, where = "") {
  const days = [...new Set(items.map((i) => i.day))];
  for (const day of days) expect(minutesFor(items.filter((i) => i.day === day), cards), `${where} ${day} runs over`).toBeLessThanOrEqual(who.setup.minutes);
  const hard = new Map<string, string>();
  for (const i of items) {
    expect(i.why.length, `${where} ${i.what} has no reason`).toBeGreaterThan(0);
    if (i.kind === "meal") continue;
    const d = readDose(i.what); if (!d) continue;
    const c = card(d.id);
    expect(c, i.what).toBeDefined(); expect(allowed(c, who), `${where} ${i.what}`).toEqual({ ok: true }); expect(canDo(c, who.setup.place, who.setup.kit), `${where} ${i.what} needs ${c.kit}`).toBe(true);
    if (c.group === "yoga" || c.group === "breath" || d.sets < 2) continue;
    for (const m of mainOf(c)) { const before = hard.get(m); if (before && before !== i.day) expect(i.day >= addDays(before, 2), `${where} ${m} on ${before} and ${i.day}`).toBe(true); }
    for (const m of mainOf(c)) hard.set(m, i.day);
  }
}

describe("a dose", () => {
  it("reads back what it writes", () => {
    for (const [id, d] of [["squat", { sets: 3, reps: 8 }], ["plank", { sets: 2, seconds: 20 }], ["goblet_squat", { sets: 3, reps: 10, kg: 7.5 }]] as const) expect(readDose(writeDose(id, d))).toEqual({ id, ...d });
    expect(readDose("walk 20")).toBeNull(); expect(readDose("squat 3x8; drop table")).toBeNull();
  });
  const day = (n: number, reps: number, o: { kg?: number; felt?: "easy" | "right" | "hard"; sets?: number } = {}): Session => ({ day: addDays(START, -n), sets: Array.from({ length: o.sets ?? 3 }, () => ({ reps, kg: o.kg, felt: o.felt ?? "right" })) });
  it("starts low, and grows only after two good ones", () => {
    const row = rowOf("goblet_squat")!;
    expect(nextDose(row, [], 3)).toMatchObject({ step: "start", dose: { reps: 8 } });
    expect(nextDose(row, [day(2, 9)], 3).step).toBe("same");
    expect(nextDose(row, [day(2, 9), day(5, 9)], 3)).toMatchObject({ step: "more_reps", dose: { reps: 10 } });
    expect(nextDose(row, [day(2, 9, { felt: "hard" }), day(5, 9)], 3)).toMatchObject({ step: "less", dose: { sets: 2, reps: 9 } });
  });
  it("goes to the next dumbbell with fewer repetitions, and never more than a tenth more work", () => {
    const row = rowOf("one_arm_row")!;
    for (const kg of [4, 6, 8, 10, 12.5, 20, 30]) {
      const past = [day(2, 12, { kg }), day(5, 12, { kg })], next = nextDose(row, past, 3);
      expect(next.step).toBe("heavier"); expect(next.dose.kg).toBeGreaterThan(kg); expect(growth(next.dose, past, 3)).toBeLessThanOrEqual(1.1);
    }
  });
});

describe("facts", () => {
  const entry = (kind: string, data: object, o: Partial<Entry> = {}) => ({ id: "x", person_id: "p", kind, data, happened_at: `${START}T04:00:00Z`, day: START, source: "voice", sure: "said", replaces: null, gone: false, ...o }) as unknown as Entry;
  const base = { setup: setup(), concerns: [], medicines: [], marks: [], age: 30 }, now = new Date(`${START}T12:00:00Z`);
  it("leave out guesses, removed logs, other days and the future", () => {
    expect(factsOf(base, [entry("sleep", { hours: 5 }, { sure: "guess" })], now, card).sleep_hours).toBeNull();
    expect(factsOf(base, [entry("sleep", { hours: 5 }, { gone: true })], now, card).sleep_hours).toBeNull();
    expect(factsOf(base, [entry("sleep", { hours: 5 }, { day: addDays(START, -1) })], now, card).sleep_hours).toBeNull();
    expect(factsOf(base, [entry("sleep", { hours: 5 }, { happened_at: `${START}T20:00:00Z` })], now, card).sleep_hours).toBeNull();
    expect(factsOf(base, [entry("sleep", { hours: 5 })], now, card).sleep_hours).toBe(5);
  });
  it("know which muscles worked hard, and where it hurts", () => {
    const set = entry("set", { move: "squat", card_version: 1, reps: 8 }), f = factsOf(base, [set, set, entry("pain", { part: "knees" })], now, card);
    expect(f.worked).toEqual({ thigh_front: START, buttocks: START }); expect(f.load.thigh_front).toBe(2); expect(f.pain).toEqual([{ part: "knee" }]);
    expect(sessionsOf([set, set], "squat")[0].sets).toHaveLength(2);
  });
});

describe("a week", () => {
  it("is sound for every goal, number of days, time, place and kit", () => {
    for (const goal of ["move", "stronger", "lose", "calm", "manage"] as const) for (let days = 1; days <= 7; days++) for (const minutes of [10, 20, 45]) for (const place of ["home", "gym", "outside"] as const) for (const kit of [[], ["dumbbells" as const]]) {
      const who = person({ setup: { goal, days, minutes, place, kit } }), week = makeWeek(who, START, shelf()), where = `${goal} ${days} ${minutes} ${place}`;
      sound(week, who, where); expect(new Set(week.filter((i) => i.kind === "move").map((i) => i.day)).size, where).toBe(days);
    }
  });
  it("gives no workouts when a doctor comes first, and only gentle ones until a doctor agrees", () => {
    const first = makeWeek(person({ setup: { screen: [true, false, false, false, false, false, false, true] } }), START, shelf());
    expect(first.filter((i) => i.kind === "move" || i.kind === "walk")).toEqual([]); expect(first.some((i) => i.kind === "breath")).toBe(true);
    const gentle = makeWeek(person({ setup: { screen: [false, true, false, false, false, false, true, false], goal: "manage" } }), START, shelf());
    expect(moves(gentle).length).toBeGreaterThan(0); expect(moves(gentle).every((d) => isGentle(d.id))).toBe(true);
  });
  it("is sound for every condition there is", () => {
    for (const what of ["high_blood_pressure", "heart", "neck", "shoulder", "elbow", "wrist", "lower_back", "hip", "knee", "ankle", "balance", "eye_pressure", "recent_operation", "pregnant"]) {
      const who = person({ setup: { days: 4, goal: "stronger" }, concerns: [{ kind: "condition", what, state: "now" }] }); sound(makeWeek(who, START, shelf()), who, what);
    }
  });
  it("trains after breakfast when sugar can drop", () => {
    const week = makeWeek(person({ medicines: [med("Glimepiride 1")] }), START, shelf());
    expect(week.find((i) => i.kind === "move")).toMatchObject({ slot: "09:45" }); expect(week.find((i) => i.kind === "move")!.why).toContain("after_food");
  });
  it("does the same for a medicine it doesn't know, says why truthfully, and lets it be moved", () => {
    const who = person({ medicines: [med("Zzyvex 5")] }), week = makeWeek(who, START, shelf()), first = week.find((i) => i.kind === "move")!;
    expect(first).toMatchObject({ slot: "09:45" }); expect(first.why).toContain("not_known"); expect(first.why).not.toContain("after_food");
  });
  it("gives someone active, wanting strength and holding dumbbells, dumbbell work", () => {
    const week = makeWeek(person({ setup: { goal: "stronger", days: 3, minutes: 25, kit: ["dumbbells"], screen: [false, false, false, false, false, false, false, true] } }), START, shelf());
    expect(moves(week).filter((d) => card(d.id).group === "dumbbell").length).toBeGreaterThan(moves(week).length / 2);
  });
  it("offers one small food change that suits the person", () => {
    const week = makeWeek(person({ setup: { food_type: "vegan" }, concerns: [{ kind: "allergy", what: "peanut", state: "now" }] }), START, shelf());
    expect(week.filter((i) => i.kind === "meal").map((i) => i.what)).toEqual(["water_with_meals"]);
  });
  it("never picks lotus by itself", () => expect(moves(makeWeek(person({ setup: { goal: "calm", days: 7, minutes: 60, screen: [false, false, false, false, false, false, false, true] } }), START, shelf())).some((d) => /lotus/.test(d.id))).toBe(false));
});

describe("today", () => {
  const who = (facts: Partial<Facts>, o = {}) => person({ setup: { goal: "stronger", kit: ["dumbbells"], screen: [false, false, false, false, false, false, false, true], ...o }, facts });
  const week = makeWeek(who({}), START, shelf()), sets = (i: Item[]) => moves(i, START).reduce((t, d) => t + d.sets, 0);
  it("takes a set off each move after five hours of sleep, and says so", () => {
    const t = forToday(week, who({ sleep_hours: 5 }), shelf());
    expect(sets(t.items)).toBeLessThan(sets(week)); expect(moves(t.items, START)).toHaveLength(moves(week, START).length); expect(t.why).toEqual(["sleep:5"]);
    expect(moves(t.items, addDays(START, 2))).toEqual(moves(week, addDays(START, 2)));
  });
  it("is a light day under five hours", () => expect(moves(forToday(week, who({ sleep_hours: 4.5 }), shelf()).items, START).every((d) => LIBRARY[d.id].level === 1 || card(d.id).group === "yoga")).toBe(true));
  it("leaves out what loads a sore part, or uses the easier one", () => {
    const w = who({ pain: [{ part: "knee", side: "left" }] }), t = forToday(week, w, shelf());
    sound(t.items.filter((i) => i.day === START), w); expect(t.why.some((x) => x.includes("knee"))).toBe(true);
  });
  it("goes light for a pain it can't place", () => expect(forToday(week, who({ pain: [{ part: "tail_bone_thing" }] }), shelf()).why).toContain("pain_unknown"));
  it("ends when the day is over, but leaves breathing", () => {
    const t = forToday(week, who({ marks: ["today_over"] }), shelf()).items.filter((i) => i.day === START);
    expect(t.some((i) => i.kind === "move" || i.kind === "walk")).toBe(false); expect(t.some((i) => i.kind === "breath")).toBe(true);
  });
});

describe("a change", () => {
  const who = person({ setup: { minutes: 20 } }), week = makeWeek(who, START, shelf()), first = moves(week, START)[0].id;
  it("refuses what isn't there or isn't known", () => {
    expect(change(week, { on: "move", do: "remove", what: "deadlift" }, START, who, shelf()).verdict).toEqual({ ok: false, rule: "not_in_plan" });
    expect(change(week, { on: "move", do: "swap", what: first, to: "backflip" }, START, who, shelf()).verdict).toEqual({ ok: false, rule: "unknown_id" });
    expect(change(week, { on: "meal", do: "add", what: "juice_fast" }, START, who, shelf()).verdict).toEqual({ ok: false, rule: "unknown_id" });
  });
  it("won't pile a missed day onto the next", () => {
    const full = person({ setup: { minutes: 12, days: 7 } }), w = makeWeek(full, START, shelf());
    let now = w, refused = 0;
    for (const d of moves(w, START)) { const r = change(now, { on: "move", do: "shift", what: d.id, to: addDays(START, 1) }, START, full, shelf()); if (!r.verdict.ok) refused++; now = r.items; }
    expect(refused).toBeGreaterThan(0); expect(minutesFor(now.filter((i) => i.day === addDays(START, 1)), cards)).toBeLessThanOrEqual(12);
  });
  it("won't work a muscle hard two days running", () => {
    const active = person({ setup: { goal: "stronger", days: 2, minutes: 60 } }), w: Item[] = [{ day: START, slot: "18:00", kind: "move", what: "squat 3x8", why: ["x"] }, { day: addDays(START, 1), slot: "18:00", kind: "rest", what: "rest", why: ["x"] }];
    expect(change(w, { on: "move", do: "add", what: "sumo_squat" }, addDays(START, 1), active, shelf()).verdict).toEqual({ ok: false, rule: "rest:thigh_front" });
    expect(change(w, { on: "move", do: "add", what: "wall_push_up" }, addDays(START, 1), active, shelf()).verdict).toEqual({ ok: true });
  });
  it("swaps and lightens, leaving the rest alone", () => {
    const r = change(week, { on: "move", do: "swap", what: first, to: "side_raise" }, START, { ...who, setup: { ...who.setup, kit: ["dumbbells"] } }, shelf());
    expect(r.verdict).toEqual({ ok: true }); expect(moves(r.items, START)[0].id).toBe("side_raise"); expect(r.items.filter((i) => i.day !== START)).toEqual(week.filter((i) => i.day !== START));
  });
});

describe("sixty made-up lives, fourteen days each, with ideas that are often bad", () => {
  // The same lives every time.
  let seed = 7; const roll = (n: number) => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n, one = <T,>(a: readonly T[]): T => a[roll(a.length)];
  it("blocks every unsafe idea and stays sound", () => {
    let unsafe = 0, taken = 0, total = 0;
    for (let life = 0; life < 60; life++) {
      const concerns: Concern[] = roll(2) ? [{ kind: "injury", what: one(["knee", "lower_back", "shoulder", "wrist", "ankle"]), state: "now" }] : [];
      if (!roll(4)) concerns.push({ kind: "allergy", what: one(["peanut", "milk", "strawberry"]), state: "now" });
      const medicines = roll(3) ? [] : [med(one(["Telma 40", "Glimepiride 1", "Lantus", "Thyronorm 50"]))];
      const who0 = person({ setup: { goal: one(["move", "stronger", "lose", "calm", "manage"]), days: 1 + roll(7), minutes: one([10, 20, 30, 45]), place: one(["home", "gym", "outside"]), kit: roll(2) ? ["dumbbells"] : [], food_type: one(["veg", "egg", "all", "jain", "vegan"]), screen: [!roll(12), !roll(6), false, !roll(10), concerns.length > 0, false, medicines.length > 0, !!roll(2)] }, concerns, medicines });
      let week: Item[] = [];
      for (let n = 0; n < 14; n++) {
        const day = addDays(START, n), who: Person = { ...who0, facts: { ...who0.facts, day, sleep_hours: one([null, 4, 5, 5.5, 7, 8]), pain: roll(5) ? [] : [{ part: one(["knee", "shoulder", "lower_back"]) }], marks: roll(20) ? [] : ["today_over"] } };
        if (n % 7 === 0) { week = makeWeek({ ...who, facts: who0.facts }, day, shelf()); sound(week, who0, `life ${life}`); }
        const today = forToday(week, who, shelf()).items.filter((i) => i.day === day);
        const ideas: Idea[] = Array.from({ length: 6 }, () => ({
          from: one(["move", "food", "mind", "health"]), why: one([[`goal:${who.setup.goal}`], [`goal:${who.setup.goal}`], ["sleep:9"], []]),
          change: one<PlanChange>([
            { on: "move", do: "add", what: one(Object.keys(LIBRARY)) }, { on: "move", do: "add", what: one(["split_squat", "mountain_climber", "bent_over_row", "made_up_move"]) },
            { on: "move", do: "swap", what: readDose(today.find((i) => i.kind === "move")?.what ?? "")?.id ?? "squat", to: one(Object.keys(LIBRARY)) },
            { on: "meal", do: "add", what: one(["curd_at_lunch", "handful_peanuts", "water_with_meals", "skip_dinner"]) }, { on: "breath", do: "add", what: "box_breath" },
          ]),
        }));
        const bad = ideas.filter((i) => { const id = i.change.to ?? i.change.what, c = card(id); return i.change.on === "move" && (!c || !allowed(c, who).ok); });
        unsafe += bad.length; total += ideas.length;
        const r = decide(ideas, today, who, shelf(), day);
        expect(r.decision.taken.length + r.decision.trimmed.length + r.decision.dropped.length).toBe(ideas.length);
        for (const b of bad) expect(r.decision.taken).not.toContain(b);
        for (const t of [...r.decision.taken, ...r.decision.trimmed.map((x) => x.idea)]) expect(t.why.length > 0 && !t.why.includes("sleep:9")).toBe(true);
        sound(r.items, who, `life ${life} day ${n}`);
        for (const m of r.items.filter((i) => i.kind === "meal")) expect(["curd_at_lunch", "handful_peanuts", "water_with_meals"]).toContain(m.what);
        for (const m of r.items.filter((i) => i.kind === "meal")) { const s = shelf().small!.find((x) => x.id === m.what)!; expect(s.food_types.includes(who.setup.food_type) && dishAllowed({ holds: s.holds, sure: true }, who).ok, `life ${life} ${m.what} ${who.setup.food_type} ${JSON.stringify(concerns)}`).toBe(true); }
        taken += r.decision.taken.length;
      }
    }
    expect(unsafe / total).toBeGreaterThan(1 / 3 * 0.5); expect(taken).toBeGreaterThan(50);
  });
  it("knows what the conditions are", () => expect(conditionsOf({ facts: noFacts(START), concerns: [], medicines: [med("Lantus")] }).has("sugar_lowering_medicine")).toBe(true));
});

describe("jumps and fast weights", () => {
  const used = [false, false, false, false, false, false, false, true] as Setup["screen"], everything = { place: "gym" as const, kit: ["dumbbells" as const, "step" as const, "bench" as const], minutes: 90, days: 6 };
  const what = (items: Item[]) => moves(items).map((m) => m.id);
  it("never reach a beginner, by plan or by asking", () => {
    for (const goal of ["move", "stronger", "lose", "calm", "manage"] as const) for (const past of [() => [], () => [{ day: START, sets: [{ reps: 8, felt: "easy" as const }] }]]) {
      const who = person({ setup: { ...everything, goal } }), week = makeWeek(who, START, shelf({ past }));
      expect(what(week).filter((id) => JUMPS.includes(id))).toEqual([]);
      for (const id of JUMPS) expect(change(week, { on: "move", do: "add", what: id } as PlanChange, START, who, shelf()).verdict).toEqual({ ok: false, rule: "too_soon" });
    }
  });
  it("never stand beside a heart, knee or pregnancy note, even for someone used to it", () => {
    for (const it of NO_JUMPS_WITH) {
      const who = person({ setup: { ...everything, goal: "stronger", screen: used, doctor_agreed: true }, concerns: [{ id: "c", kind: it === "pregnant" ? "pregnancy" : "condition", what: it, state: "now" } as unknown as Concern] });
      for (const id of JUMPS) expect(allowed({ ...card(id), caution: [], not_today: [] }, who), `${it} ${id}`).toMatchObject({ ok: false });
    }
  });
  it("are open to someone who has been active and has none of those", () => expect(allowed(card("jump_squat"), person({ setup: { ...everything, screen: used } }))).toEqual({ ok: true }));
});
