import { readFileSync } from "node:fs";
import { readCard } from "@taal/cards";
import { NOBODY, type Entry, type Profile } from "@taal/store";
import { describe, expect, it } from "vitest";
import { changePlan, cycleStart, forLesson, newWeek, onlyHere, overUntil, personOf, planToday, remake, swapsFor, weekChanges, weekIsOver, type Held } from "./person";

const cards = ["squat", "sit_to_stand"].map((id) => readCard(readFileSync(`content/moves/${id}.yaml`, "utf8"), id)), now = new Date("2026-12-26T06:00:00Z");
const held = (profile: Partial<Profile> = {}, entries: Entry[] = []): Held => ({ profile: { ...NOBODY, ...profile, setup: { screen: [false, false, false, false, false, false, false, true], goal: "stronger", ...profile.setup } }, entries, now, zone: "Asia/Kolkata", cards });
const entry = (kind: string, data: object) => ({ id: "e", person_id: "p", kind, data, happened_at: "2026-12-26T02:00:00Z", day: "2026-12-26", source: "voice", sure: "said", replaces: null, gone: false }) as unknown as Entry;

describe("the plan on this device", () => {
  it("offers nothing but breathing to somebody under 18, also from a plan made before the year was put right", () => {
    const old = newWeek(held()), young = held({ birth_year: 2010 }); expect(old.some((i) => i.kind === "move")).toBe(true);
    expect(planToday(young, old).items.filter((i) => i.kind === "move")).toEqual([]); expect(newWeek(young).filter((i) => i.kind === "move")).toEqual([]); expect(personOf(young).facts.gate).toBe("doctor");
    for (const h of [held(), young]) expect(changePlan(h, old.filter((i) => !i.what.startsWith("squat ")), { on: "move", do: "add", what: "squat" }, "2026-12-27").verdict).toMatchObject(h === young ? { ok: false, rule: "doctor_first" } : { ok: true });
    expect(personOf(held({ birth_year: 2008 })).facts.gate).toBe("go"); expect(personOf(held({ birth_year: null })).facts.gate).toBe("go");
  });
  it("starts today, lasts seven days and then is over", () => {
    const week = newWeek(held()); expect(week[0].day).toBe("2026-12-26"); expect(week.some((i) => i.what.startsWith("squat "))).toBe(true);
    expect(weekIsOver(week, "2026-12-26")).toBe(false); expect(weekIsOver(week, "2027-01-02")).toBe(true); expect(weekIsOver([], "2026-12-26")).toBe(true);
  });
  it("gets lighter after a short night, under the same ids", () => {
    const week = newWeek(held()), t = planToday(held({}, [entry("sleep", { hours: 5 })]), week), before = week.find((i) => i.what.startsWith("squat "))!;
    expect(t.why).toEqual(["sleep:5"]); expect(t.items.find((i) => i.what.startsWith("squat "))).toMatchObject({ id: before.id }); expect(t.items.find((i) => i.id === before.id)!.what).not.toBe(before.what);
  });
  it("swaps in the easier move for a sore knee, and keeps what is done", () => {
    const week = newWeek(held()).map((i) => (i.kind === "breath" ? { ...i, state: "done" as const } : i)), t = planToday(held({}, [entry("pain", { part: "knee" })]), week);
    expect(t.items.some((i) => i.what.startsWith("squat "))).toBe(false); expect(new Set(t.items.map((i) => i.id)).size).toBe(t.items.length);
  });
  it("ticks the line that was really done when another one was left out", () => {
    const line = (id: string, what: string) => ({ id, day: "2026-12-26", slot: "morning", kind: "move", what, why: [], state: "to_do" as const, entry_id: null });
    const t = planToday(held({}, [entry("pain", { part: "knee" })]), [line("jacks", "jumping_jack 2x20"), line("squats", "squat 3x8")]);
    expect(t.items.map((i) => [i.id, i.what.split(" ")[0]])).toEqual([["squats", "sit_to_stand"]]);
  });
  it("puts another in the place of a movement that the language on screen doesn't have, and leaves the rest alone", () => {
    const line = (id: string, what: string, state = "to_do" as "to_do" | "done", day = "2026-12-27") => ({ id, day, slot: "18:00", kind: "move", what, why: ["goal:stronger"], state, entry_id: null });
    const plan = [line("past", "cossack_squat 2x8", "to_do", "2026-12-20"), line("did", "cossack_squat 2x8", "done"), line("gone", "cossack_squat 2x8"), line("press", "arnold_press 2x8"), line("stays", "sit_to_stand 2x8", "to_do", "2026-12-29")], next = onlyHere(held(), plan)!;
    expect(next.map((i) => i.id)).toEqual(["past", "did", "gone", "stays"]); expect(next[2]).toMatchObject({ day: "2026-12-27", why: ["goal:stronger"], state: "to_do" }); expect(next[2].what).toMatch(/^(squat|sit_to_stand) 2x/);
    expect([next[0], next[1], next[3]]).toEqual([plan[0], plan[1], plan[4]]);
    // Never two hard days for the same legs: then it goes, and nothing takes its place.
    expect(onlyHere(held(), [line("gone", "cossack_squat 2x8"), line("stays", "sit_to_stand 2x8", "to_do", "2026-12-28")])!.map((i) => i.id)).toEqual(["stays"]);
    expect(onlyHere(held(), next)).toBeNull(); expect(onlyHere({ ...held(), cards: [] }, plan)).toBeNull(); expect(onlyHere(held(), newWeek(held()))).toBeNull();
  });
  it("gives no workout to someone who skipped the health questions", () => expect(newWeek({ ...held(), profile: NOBODY }).filter((i) => i.kind === "move")).toEqual([]));
  it("tells the lesson what to be careful of, and not why", () => {
    const l = forLesson(held({ medicines: [{ id: "m", name: "Glimepiride 1", ingredient: "", strength: null, times: [], food: "any", active: true }] }, [entry("pain", { part: "knee", side: "left" })]));
    expect(l).toMatchObject({ gate: "go", lowersSugar: true, careful: ["left knee hurts today"] }); expect(JSON.stringify(l)).not.toMatch(/Glimepiride/);
  });
  it("ends a day at four in the morning", () => { expect(new Date(overUntil(now, "Asia/Kolkata")).getTime()).toBeGreaterThanOrEqual(Date.parse("2026-12-26T22:30:00Z")); expect(personOf(held()).facts.day).toBe("2026-12-26"); });
  it("changes one line and leaves the rest as they were, ids and all", () => {
    const all = ["squat", "sit_to_stand", "sumo_squat", "wall_sit", "knee_push_up", "push_up"].map((id) => readCard(readFileSync(`content/moves/${id}.yaml`, "utf8"), id)), h = { ...held({ setup: { days: 3, minutes: 45 } as never }), cards: all };
    const week = newWeek(h), one = week.find((i) => i.kind === "move" && swapsFor(h, week, i).length)!, id = one.what.split(" ")[0], to = swapsFor(h, week, one)[0].id;
    const r = changePlan(h, week, { on: "move", do: "swap", what: id, to }, one.day); expect(r.verdict.ok).toBe(true);
    expect(r.plan).toHaveLength(week.length); expect(r.plan.find((i) => i.id === one.id)!.what).toMatch(new RegExp(`^${to} `)); expect(r.plan.filter((i) => i.id !== one.id)).toEqual(expect.arrayContaining(week.filter((i) => i.id !== one.id)));
    const out = changePlan(h, week, { on: "move", do: "remove", what: id }, one.day); expect(out.plan.some((i) => i.id === one.id)).toBe(false);
  });
  it("says which rule stops a change, and changes nothing", () => {
    const h = held({}, [entry("pain", { part: "knee" })]), week = newWeek(held()), day = week.find((i) => i.kind === "move")!.day, r = changePlan(h, week.filter((i) => !i.what.startsWith("squat ")), { on: "move", do: "add", what: "squat" }, day);
    expect(r.verdict.ok).toBe(false); expect(changePlan(h, week, { on: "move", do: "swap", what: "squat", to: "handstand" }, day)).toMatchObject({ verdict: { ok: false }, plan: week });
  });
  it("never touches what is done", () => { const week = newWeek(held()).map((i) => ({ ...i, state: "done" as const })), one = week.find((i) => i.kind === "move")!; expect(changePlan(held(), week, { on: "move", do: "remove", what: one.what }, one.day)).toMatchObject({ verdict: { ok: false, rule: "not_in_plan" }, plan: week }); });
  it("counts seven days from the day setup was finished", () => { expect(cycleStart({ ...held({ ready_at: "2026-12-26T05:00:00Z" }) })).toBe("2026-12-26"); expect(cycleStart({ ...held({ ready_at: "2026-12-16T05:00:00Z" }) })).toBe("2026-12-23"); });
  it("makes the days to come again after a change, and keeps what was done", () => {
    const h = held({ ready_at: "2026-12-24T06:00:00Z", setup: { days: 5, minutes: 20 } as never }), before = [...newWeek(h, "2026-12-24")].map((i, n) => (n === 0 || (i.day === "2026-12-26" && i.kind === "breath") ? { ...i, state: "done" as const } : i));
    const after = { ...h, profile: { ...h.profile, setup: { ...h.profile.setup, goal: "calm" as const } } }, next = remake(after, before);
    expect(weekChanges(h, after)).toBe(true); expect(next.filter((i) => i.day < "2026-12-26")).toEqual(before.filter((i) => i.day < "2026-12-26")); expect(next.filter((i) => i.state === "done")).toEqual(before.filter((i) => i.state === "done"));
    expect(next.at(-1)!.day <= "2026-12-30").toBe(true); expect(new Set(next.map((i) => i.id)).size).toBe(next.length);
  });
  it("leaves the week alone when only a name changes, and not when a doctor has to agree first", () => {
    const h = held(); expect(weekChanges(h, { ...h, profile: { ...h.profile, name: "Asha" } })).toBe(false);
    const heart = { ...h, profile: { ...h.profile, setup: { ...h.profile.setup, screen: [true, false, false, false, false, false, false, true] as never } } }; expect(weekChanges(h, heart)).toBe(true); expect(remake(heart, newWeek(h)).some((i) => i.kind === "move" && i.state === "to_do")).toBe(false);
  });
});
