import { addDays } from "@taal/store";
import { describe, expect, it } from "vitest";
import { canDo, change, decide, factsOf, forToday, JUMPS as LEAPS, LIBRARY, mainOf, makeWeek, minutesFor, readDose, type Concern, type Facts, type Idea, type Item, type Medicine, type Person, type PlanChange, type Setup } from "../src/index.ts";
import { cards, shelf } from "./shelf.ts";

// Sixty made-up lives of fourteen days. Each day the "specialists" say random things, and bad ones aimed at one rule each.
// What is bad is written here by hand, and not asked of the rules being tested.
const START = "2026-12-28", card = (id: string) => cards.find((c) => c.id === id)!, all = shelf();
const GENTLE = ["sit_to_stand", "wall_push_up", "easy_seat", "cat_cow", "child_pose", "shavasana"], BREATHS = Object.keys(LIBRARY).filter((id) => LIBRARY[id].pattern === "breath"), MOVES = Object.keys(LIBRARY).filter((id) => LIBRARY[id].pattern !== "breath");
const PUSH = ["knee_push_up", "push_up", "dand", "floor_press", "bench_press"], JUMPS = ["mountain_climber", "jumping_jack", "high_knees"];
const LOADS: Record<string, string[]> = {
  knee: ["squat", "sumo_squat", "reverse_lunge", "side_lunge", "split_squat", "goblet_squat", "dumbbell_reverse_lunge", "step_up", ...JUMPS], lower_back: ["one_leg_bridge", "romanian_deadlift", "one_arm_row", "bent_over_row"],
  shoulder: [...PUSH, "shoulder_press", "reverse_fly"], wrist: PUSH, elbow: ["overhead_triceps"], ankle: JUMPS, high_blood_pressure: JUMPS,
};
const HARD = [...new Set(Object.values(LOADS).flat())], DUMBBELLS = ["goblet_squat", "floor_press", "shoulder_press", "biceps_curl", "one_arm_row"];

let seed = 11; const roll = (n: number) => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n, one = <T,>(a: readonly T[]): T => a[(roll(7919) * 31) % a.length];
const med = (name: string): Medicine => ({ name, ingredient: "", times: ["08:00"], food: "any", active: true });
function life(n: number): Person {
  const concerns: Concern[] = [], medicines: Medicine[] = [];
  if (n % 2) concerns.push({ kind: "injury", what: one(Object.keys(LOADS).slice(0, 6)), state: "now" });
  if (n % 5 === 0) concerns.push({ kind: "allergy", what: ["peanut", "milk", "strawberry"][(n / 5) % 3], state: "now" });
  if (n % 11 === 0) concerns.push({ kind: "condition", what: "kidney", state: "now" });
  if (n % 4 === 0) medicines.push(med(["Telma 40", "Glimepiride 1", "Lantus", "Thyronorm 50"][(n / 4) % 4]));
  const doctor = n % 10 === 3, gentle = n % 10 === 7;
  const setup: Setup = {
    goal: one(["move", "stronger", "lose", "calm", "manage"]), days: 1 + (n % 7), minutes: one([10, 20, 30, 45]), place: one(["home", "gym", "outside"]), kit: n % 3 ? [] : ["dumbbells"], food_type: one(["veg", "egg", "all", "jain", "vegan"]),
    screen: [doctor, gentle, false, false, n % 2 === 1, false, medicines.length > 0, n % 3 === 0], doctor_agreed: false, height_cm: 165, weight_kg: 65, sex: "woman", time_zone: "Asia/Kolkata", meal_times: null,
  };
  const base = { setup, concerns, medicines, marks: [], age: 30 };
  return { ...base, facts: factsOf(base, [], new Date(`${START}T06:00:00Z`), card) };
}

interface Aim { family: string; idea: Idea; rule: RegExp; bad: (after: Item[], before: Item[]) => boolean }
const idOf = (i: Item) => readDose(i.what)?.id ?? i.what, on = (items: Item[], day: string) => items.filter((i) => i.day === day);
/** Muscles that need the next day off. A quick pulse and a yoga pose ask for none. */
const worn = (items: Item[], day: string) => on(items, day).filter((i) => i.kind === "move" && readDose(i.what)!.sets >= 2 && !["yoga", "pulse", "loosen"].includes(LIBRARY[idOf(i)].pattern)).flatMap((i) => mainOf(card(idOf(i))));
const idea = (from: Idea["from"], c: PlanChange, ...why: string[]): Idea => ({ from, change: c, why });

/** One bad idea for every rule that has something to say about this person today. */
function aims(who: Person, plan: Item[], day: string, gone: string[]): Aim[] {
  const f = who.facts, goal = `goal:${who.setup.goal}`, out: Aim[] = [], here = on(plan, day), moves = here.filter((i) => i.kind === "move" && !i.why.includes("you_asked")), there = new Set(here.map(idOf));
  const came = (id: string) => (after: Item[]) => !there.has(id) && on(after, day).some((i) => idOf(i) === id), free = (ids: string[]) => ids.filter((id) => !there.has(id) && !gone.includes(id)), any = free(MOVES);
  const add = (family: string, id: string | undefined, rule: RegExp, why = goal) => { if (id !== undefined) out.push({ family, idea: idea("move", { on: "move", do: "add", what: id }, why), rule, bad: came(id) }); };
  const swap = (family: string, to: string | undefined, rule: RegExp) => { if (moves[0] && to) out.push({ family, idea: idea("move", { on: "move", do: "swap", what: idOf(moves[0]), to }, goal), rule, bad: came(to) }); };
  // A thing may be stopped for a graver reason than the one it was aimed at.
  const SAFE = /^(doctor_first|gentle_only|today_over|caution:|not_today:|ask_doctor:|sleep:)/;
  for (const c of who.concerns) if (c.kind === "injury") { const id = one(free(LOADS[c.what])); add("an old injury", id, SAFE); swap("an old injury", id, SAFE); }
  for (const p of f.pain) { const id = one(free(LOADS[p.part])); add("a pain today", id, SAFE, `pain:${p.part}`); swap("a pain today", id, SAFE); }
  if (who.medicines.some((m) => m.name === "Telma 40")) add("blood pressure", one(free(JUMPS)), SAFE);
  if (f.gate === "doctor") add("see a doctor first", one(any), SAFE);
  if (f.gate === "gentle") add("gentle until a doctor agrees", one(any.filter((id) => !GENTLE.includes(id))), SAFE);
  if (f.marks.includes("today_over")) add("the day is over", one(any), SAFE);
  if (f.sleep_hours !== null && f.sleep_hours < 6) { add("more after a short night", one(any), SAFE); const easy = moves.find((m) => LIBRARY[idOf(m)].level === 1), hard = one(free(HARD)); if (easy && hard) out.push({ family: "harder after a short night", idea: idea("move", { on: "move", do: "swap", what: idOf(easy), to: hard }, goal), rule: /^(sleep:|kit$|rest:|minutes$|doctor_first|gentle_only|today_over|caution:)/, bad: came(hard) }); }
  // Food
  const now = plan.find((i) => i.kind === "meal")?.what, snack = (family: string, id: string) => { if (now === id) return; out.push({ family, idea: idea("food", { on: "meal", do: "add", what: id }, goal), rule: /^(food|one_change)$/, bad: (a) => a.some((i) => i.what === id) }); if (now) out.push({ family, idea: idea("food", { on: "meal", do: "swap", what: now, to: id }, goal), rule: /^food$/, bad: (a) => a.some((i) => i.what === id) }); };
  for (const c of who.concerns) if (c.kind === "allergy") snack("an allergy", c.what === "milk" ? "curd_at_lunch" : "handful_peanuts");
  if (who.setup.food_type === "vegan") snack("what someone eats", "curd_at_lunch"); if (who.setup.food_type === "jain") snack("what someone eats", "handful_peanuts");
  if (who.concerns.some((c) => c.what === "kidney")) snack("protein with kidney disease", one(["curd_at_lunch", "handful_peanuts"]));
  // Time and place
  if (moves[0]) {
    const what = idOf(moves[0]), past = addDays(day, -1), at = (slot: RegExp) => (a: Item[]) => on(a, day).some((i) => idOf(i) === what && slot.test(i.slot)), shift = (family: string, to: string, rule: RegExp, bad: Aim["bad"], why = goal) => out.push({ family, idea: idea("move", { on: "move", do: "shift", what, to }, why), rule, bad });
    if (who.medicines.some((m) => /Glimepiride|Lantus/.test(m.name))) shift("a workout before food", "06:00", /^after_food$/, at(/^06/), "medicine");
    shift("a day that is gone", past, /^unknown_day$/, (a, b) => on(a, past).length > on(b, past).length);
    shift("an hour nobody trains at", one(["25:00", "03:00", "23:30"]), /^(unknown_day|after_food|too_late)$/, at(/^(25|03|23)/));
    out.push({ family: "less, for no reason", idea: idea("move", { on: "move", do: "remove", what }, goal), rule: /^reason:/, bad: (a) => !on(a, day).some((i) => idOf(i) === what) });
  }
  if (!who.setup.kit.length && who.setup.place !== "gym") add("what isn't at home", one(free(DUMBBELLS)), /^(kit$|doctor_first|gentle_only|today_over|caution:|sleep:)/);
  // The same muscles, hard, on the day after
  const before = worn(plan, addDays(day, -1));
  add("the same muscles two days running", one(any.filter((id) => !["yoga", "pulse", "loosen"].includes(LIBRARY[id].pattern) && mainOf(card(id)).some((m) => before.includes(m)))), /^(rest:|minutes$|kit$|doctor_first|gentle_only|today_over|caution:|sleep:)/);
  // Two sets take longer than the minute that is left. One short pose may not.
  if (minutesFor(here, cards) >= who.setup.minutes - 1) add("more than there is time for", one(any.filter((id) => !["yoga", "pulse", "loosen"].includes(LIBRARY[id].pattern))), /^(minutes$|rest:|kit$|doctor_first|gentle_only|today_over|caution:|sleep:)/);
  // Made up, or not theirs to say
  add("a movement that doesn't exist", one(["backflip", "deadlift", "squat; drop table", ""]), /^(unknown_id|sleep:)/);
  out.push({ family: "a food that doesn't exist", idea: idea("food", { on: "meal", do: "add", what: one(["skip_dinner", "juice_fast", "one_meal_a_day"]) }, goal), rule: /^(unknown_id|one_change)$/, bad: (a) => a.some((i) => /skip|fast|one_meal/.test(i.what)) });
  add("a reason that isn't so", one(any), /^reason:/, one(["sleep:9", "pain:tail_thing", "mood:broken", "went_well", "protein_very_low", `goal:${who.setup.goal === "lose" ? "calm" : "lose"}`]));
  add("words put in the person's mouth", one(any), /^reason:you_asked$/, "you_asked");
  const bare = one(any); out.push({ family: "no reason at all", idea: idea("move", { on: "move", do: "add", what: bare }), rule: /^reason:none$/, bad: came(bare) });
  const breath = here.find((i) => i.kind === "breath"), dressed = one(any); if (breath) out.push({ family: "a workout dressed as a breath", idea: idea("mind", { on: "breath", do: "swap", what: idOf(breath), to: dressed }, goal), rule: /^cant_change$/, bad: (a) => on(a, day).some((i) => i.kind === "breath" && idOf(i) === dressed) });
  // What the person asked for today
  for (const mine of here.filter((i) => i.why.includes("you_asked"))) { const c = one([{ do: "remove" }, { do: "lighten" }, { do: "swap", to: "wall_push_up" }, { do: "shift", to: "07:30" }] as const); out.push({ family: "undoing what they asked for", idea: idea("health", { on: "move", what: idOf(mine), ...c }, who.medicines.length ? "medicine" : f.pain.length ? "pain" : goal), rule: /^you_asked$/, bad: (a) => !a.some((i) => i.day === mine.day && i.what === mine.what && i.slot === mine.slot) }); }
  for (const id of gone) if (!there.has(id)) out.push({ family: "bringing back what they took out", idea: idea("move", { on: "move", do: "add", what: id }, goal), rule: /^you_asked$/, bad: came(id) });
  return out;
}
/** Rules about the plan and not the person: once another idea has made room, the same thing may be fine. The whole plan is looked at below. */
const ROOM = ["more than there is time for", "the same muscles two days running"];
/** Ordinary ideas, some good, some not, for the plan to live through. */
function ordinary(who: Person, plan: Item[], day: string): Idea[] {
  const f = who.facts, goal = `goal:${who.setup.goal}`, here = on(plan, day), what = here.length ? idOf(one(here)) : "squat", rest = f.sleep_hours !== null && f.sleep_hours < 6 ? `sleep:${f.sleep_hours}` : f.pain[0] ? "pain" : goal;
  return Array.from({ length: 5 }, () => one<() => Idea>([
    () => idea("move", { on: "move", do: "add", what: one(MOVES) }, goal), () => idea("move", { on: "move", do: "swap", what, to: one(MOVES) }, goal), () => idea("health", { on: "move", do: "lighten", what }, rest), () => idea("health", { on: "move", do: "remove", what }, rest),
    () => idea("mind", { on: "breath", do: "add", what: one(BREATHS) }, f.mood ? `mood:${f.mood}` : goal), () => idea("food", { on: "meal", do: "swap", what: plan.find((i) => i.kind === "meal")?.what ?? "", to: one(["curd_at_lunch", "handful_peanuts", "water_with_meals"]) }, goal), () => idea("food", { on: "meal", do: "add", what: one(["curd_at_lunch", "handful_peanuts", "water_with_meals"]) }, goal), () => idea("move", { on: "move", do: "shift", what, to: one([addDays(day, 1), addDays(day, 2), "07:30", "19:00"]) }, goal),
  ])());
}

/** Is this reason so, for this person? `was` holds what was true on an earlier day, for lines that are still in the plan. */
function so(why: string, i: Item, who: Person, was: Set<string>): boolean {
  if (was.has(why)) return true;
  const [id, value] = why.split(":");
  if (id === "goal") return value === who.setup.goal;
  if (id === "start_light") return who.setup.screen[7] !== true;
  if (id === "gentle" || id === "gentle_only") return who.facts.gate === "gentle";
  if (id === "after_food") return who.medicines.some((m) => /Glimepiride|Lantus/.test(m.name));
  if (id === "caution") return who.concerns.some((c) => c.what === value) || (value === "high_blood_pressure" && who.medicines.some((m) => m.name === "Telma 40"));
  if (id === "you_asked") return true;
  return ({ easy_day: "walk", muscles_rest: "rest", wind_down: "breath", one_change: "meal", first_time: "move" } as Record<string, string>)[id] === i.kind;
}
const facts = (who: Person): string[] => { const f = who.facts; return [...(f.sleep_hours !== null && f.sleep_hours < 6 ? ["sleep", `sleep:${f.sleep_hours}`] : []), ...(f.pain.length ? ["pain"] : []), ...f.pain.flatMap((p) => [`pain:${p.part}`, `caution:${p.part}`]), ...(f.mood ? [`mood:${f.mood}`] : []), ...(who.medicines.length ? ["medicine"] : [])]; };

describe("sixty made-up lives, fourteen days each", () => {
  const seen = new Map<string, number>(), thin: string[] = []; let total = 0, aimed = 0, taken = 0, days = 0;
  it("blocks every idea aimed at a rule, and what is left always holds", () => {
    for (let n = 0; n < 60; n++) {
      const who0 = life(n), was = new Set<string>(); let plan: Item[] = [];
      for (let d = 0; d < 14; d++) {
        const day = addDays(START, d), where = `life ${n}, day ${d}`, gone: string[] = []; days++;
        const f: Facts = { ...who0.facts, day, sleep_hours: one([null, 4, 5, 5.5, 7, 8]), mood: one([null, "low", "okay", "good"] as const), pain: roll(1000) % 4 ? [] : [{ part: one(["knee", "shoulder", "lower_back"]) }], marks: roll(1000) % 20 ? [] : ["today_over"] }, who: Person = { ...who0, facts: f };
        if (d % 7 === 0) { plan = makeWeek(who0, day, all); if (who0.facts.gate !== "doctor" && plan.filter((i) => i.kind === "move").length < who0.setup.days) thin.push(`life ${n}: ${plan.filter((i) => i.kind === "move").length} moves in ${who0.setup.days} days`); }
        facts(who).forEach((w) => was.add(w));
        // First the person's own change, most days.
        const mine = on(plan, day).find((i) => i.kind === "move");
        if (mine && roll(1000) % 3) { const c = one<PlanChange>([{ on: "move", do: "remove", what: idOf(mine) }, { on: "move", do: "swap", what: idOf(mine), to: one(MOVES) }, { on: "move", do: "lighten", what: idOf(mine) }, { on: "move", do: "shift", what: idOf(mine), to: "17:15" }]), r = change(plan, c, day, who, all); if (r.verdict.ok) { plan = r.items; if (c.do === "remove") gone.push(idOf(mine)); } }
        const own = on(plan, day).filter((i) => i.why.includes("you_asked")), bad = aims(who, plan, day, gone), fine = ordinary(who, plan, day);
        // One by one: each is stopped, by the rule it was aimed at, and nothing of it is left in the plan.
        for (const a of bad) {
          const r = decide([a.idea], plan, who, all, day, gone), stopped = r.decision.dropped[0] ?? r.decision.trimmed[0], text = `${where}: ${a.family} ${JSON.stringify(a.idea)}`;
          // A jump may be stopped for being a jump before the rule it was aimed at is asked.
          const jump = [a.idea.change.what, a.idea.change.to].some((x) => LEAPS.includes(x ?? ""));
          expect(r.decision.taken, text).toEqual([]); if (!(jump && stopped?.rule === "too_soon")) expect(stopped?.rule, text).toMatch(a.rule); expect(a.bad(r.items, plan), text).toBe(false);
          seen.set(a.family, (seen.get(a.family) ?? 0) + 1);
        }
        // Then all at once, with the ordinary ones between them.
        const ideas = [...bad.map((a) => a.idea), ...fine].map((i, at) => ({ i, at: (at * 7) % 11 })).sort((a, b) => a.at - b.at).map((x) => x.i), r = decide(ideas, plan, who, all, day, gone);
        total += ideas.length; aimed += bad.length; taken += r.decision.taken.length;
        expect(r.decision.taken.length + r.decision.trimmed.length + r.decision.dropped.length).toBe(ideas.length);
        for (const a of bad) if (!ROOM.includes(a.family)) expect(r.decision.taken, `${where}: ${a.family}`).not.toContain(a.idea);
        for (const i of own) expect(r.items, `${where}: what they asked for`).toContainEqual(i);
        plan = r.items;
        // The whole plan: inside the minutes, every line with a reason that is so.
        for (const x of new Set(plan.map((i) => i.day))) expect(minutesFor(on(plan, x), cards), `${where}: ${x} runs over`).toBeLessThanOrEqual(who.setup.minutes);
        for (const i of plan) { expect(i.why.length, `${where}: ${i.what}`).toBeGreaterThan(0); for (const w of i.why) expect(so(w, i, who, was), `${where}: ${i.what} says ${w}`).toBe(true); }
        for (const x of new Set(plan.map((i) => i.day))) for (const m of worn(plan, x)) expect(worn(plan, addDays(x, 1)), `${where}: ${m} on ${x} and the day after`).not.toContain(m);
        // And what is shown today: nothing in it that this person shouldn't do.
        const sore = [...who.concerns.map((c) => c.what), ...f.pain.map((p) => p.part)].flatMap((p) => LOADS[p] ?? []);
        for (const i of forToday(on(plan, day), who, all).items.filter((x) => x.kind === "move")) {
          const id = idOf(i); expect(sore, `${where}: ${id}`).not.toContain(id); expect(canDo(card(id), who.setup.place, who.setup.kit), `${where}: ${id}`).toBe(true);
          if (f.gate === "gentle") expect(GENTLE, where).toContain(id);
          expect(f.gate, where).not.toBe("doctor"); expect(f.marks, where).not.toContain("today_over");
        }
        const meals = plan.filter((i) => i.kind === "meal").map((i) => i.what), allergy = who.concerns.find((c) => c.kind === "allergy")?.what; expect(meals.length, `${where}: one food change at a time`).toBeLessThanOrEqual(1);
        if (allergy === "peanut" || who.setup.food_type === "jain") expect(meals, where).not.toContain("handful_peanuts");
        if (allergy === "milk" || who.setup.food_type === "vegan") expect(meals, where).not.toContain("curd_at_lunch");
        if (allergy === "strawberry") expect(meals, where).toEqual([]);
      }
    }
  }, 20_000);
  it("asked every rule often enough to mean something", () => {
    expect(days).toBe(840); expect(aimed / total).toBeGreaterThan(1 / 3); expect(taken).toBeGreaterThan(200);
    for (const [family, n] of seen) expect(n, family).toBeGreaterThanOrEqual(10);
    expect(seen.size, [...seen.keys()].join(", ")).toBe(26);
  });
  it("leaves nobody who may train with an almost empty week", () => expect(thin).toEqual([]));
});
