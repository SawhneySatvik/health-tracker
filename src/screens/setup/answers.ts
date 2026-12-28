// Setup by talking. What the coach asks next, and what an answer changes. A tap on an answer and a spoken one are the same thing here.
import { newId, type Medicine, type Profile } from "@taal/store";
import { WHERE, WHICH, type Asking, type Fill } from "@/setup-turn";
import type { Say, WordKey } from "../shell/words";
import { bodyName } from "../week/words";
import { answerActive, answerHealth, answerMedicines, answerYes, hasConcern, needsDoctor, screenOf, toggle, tooYoung, yearOf, yesOf, type Step } from "./steps";

/** Which page a question belongs to. */
export const PAGE: Record<Asking, Step> = { goal: "goal", time: "time", place: "place", food: "food", allergy: "food", health: "health", health_more: "health", which: "more", where: "more", doctor: "more", active: "active", medicines: "medicines", medicine_time: "medicines", medicines_more: "medicines", about: "about", person: "person" };
const FIRST: Record<Step, Asking | null> = { goal: "goal", time: "time", place: "place", food: "food", health: "health", more: "which", active: "active", medicines: "medicines", about: "about", person: "person", week: null };

/** What only this talk knows: what was answered with a no, what was put off, and what is still being told. */
export interface Asked { done: ReadonlySet<Asking>; /** More than one can be told, so it is asked again until they say that is all. */ more: "health" | "medicines" | null; /** A medicine whose hour is still to come. */ hour: string | null }
export const FRESH: Asked = { done: new Set(), more: null, hour: null };
/** Someone who opens the talk on a page is asked about that page first. */
export const startAt = (step: Step, p: Profile): Asked => { const first = FIRST[step], before = first ? ORDER.slice(0, ORDER.indexOf(first)) : []; return { ...FRESH, done: new Set(before.filter((a) => open[a](p) && !["health", "which", "where", "doctor", "active", "medicines"].includes(a))) }; };

const ORDER: Asking[] = ["goal", "time", "place", "food", "allergy", "health", "which", "where", "doctor", "active", "medicines", "about", "person"];
const open: Record<(typeof ORDER)[number], (p: Profile) => boolean> = {
  goal: (p) => !p.setup.goal, time: (p) => !p.setup.days || !p.setup.minutes, place: (p) => !p.setup.place, food: (p) => !p.setup.food_type, allergy: (p) => !p.concerns.some((c) => c.kind === "allergy"),
  health: (p) => screenOf(p).slice(0, 6).some((a) => a === null), which: (p) => screenOf(p)[1] === true && !WHICH.some((w) => hasConcern(p, w)), where: (p) => screenOf(p)[4] === true && !p.concerns.some((c) => c.kind === "injury"),
  doctor: (p) => needsDoctor(p) && p.setup.doctor_agreed === undefined, active: (p) => screenOf(p)[7] === null, medicines: (p) => screenOf(p)[6] === null, about: (p) => !p.name || !p.birth_year, person: (p) => !p.look, health_more: () => false, medicine_time: () => false, medicines_more: () => false,
};
/** The next question, or nothing when all of it has been asked. */
export function nextAsk(p: Profile, a: Asked): Asking | null {
  // Nothing more is asked of somebody under 18. Their year can be wrong, so it is asked for once.
  if (tooYoung(p.birth_year)) return a.done.has("about") ? null : "about";
  if (a.more === "health") return "health_more";
  if (a.more === "medicines") return a.hour ? "medicine_time" : "medicines_more";
  const next = ORDER.find((x) => !a.done.has(x) && open[x](p)) ?? null;
  // Something was ticked on the page before the talk began: "none of these" would be no answer to that.
  return next === "health" && yesOf(p).length ? "health_more" : next;
}

type Change = Partial<Profile>;
const join = (p: Profile, c: Change): Profile => ({ ...p, ...c });
/** What changes on the device, what the talk should know next, and what to say was written down. */
export function take(p: Profile, a: Asked, asking: Asking, f: Fill, say: Say): { change: Change; asked: Asked; did: string } {
  let q = p; const did: string[] = [], done = new Set(a.done); let { more, hour } = a;
  const set = (c: Partial<Profile["setup"]>) => { q = join(q, { setup: { ...q.setup, ...c } }); }, told = (key: WordKey, blanks?: Record<string, string | number>) => did.push(say(key, blanks));
  if (f.goal) { set({ goal: f.goal }); told(`setup.goal.${f.goal}`); }
  if (f.days) { set({ days: f.days }); told("setup.did.days", { n: f.days }); }
  if (f.minutes) { set({ minutes: f.minutes }); told("setup.did.minutes", { n: f.minutes }); }
  if (f.place) { set({ place: f.place }); told(`setup.place.${f.place}`); }
  if (f.kit) { set({ kit: f.kit.flatMap((k) => (k === "dumbbells" ? ["dumbbell" as const, "dumbbells" as const] : [k])) }); for (const k of f.kit) told(`setup.kit.${k}`); }
  if (f.food_type) { set({ food_type: f.food_type }); told(`setup.food.${f.food_type}`); }
  if (f.allergies) {
    const had = q.concerns.filter((c) => c.kind === "allergy").map((c) => c.what.toLowerCase()), fresh = f.allergies.filter((w) => !had.includes(w.toLowerCase()));
    q = join(q, { concerns: [...q.concerns, ...fresh.map((what) => ({ id: newId(), kind: "allergy" as const, what, state: "now" as const }))] }); done.add("allergy"); if (fresh.length) told("you.food.without", { what: fresh.join(", ") });
  }

  // A yes counts at once. The others stay open until they say that is all: silence is never a no.
  if (f.health?.length) {
    q = join(q, answerYes(q, f.health));
    if (screenOf(q).slice(0, 6).some((x) => x === null)) more = "health";
    if (!f.which && !f.where) for (const n of f.health) told(`setup.health.${(n + 1) as 1}`);
  }
  for (const w of f.which ?? []) if (!hasConcern(q, w)) { q = join(q, toggle(q, "condition", w)); told(`setup.more.${w}`); }
  for (const w of f.where ?? []) if (!hasConcern(q, w)) { q = join(q, toggle(q, "injury", w)); did.push(bodyName(w, say)); }
  for (const w of f.other ?? []) if (!hasConcern(q, w)) { q = join(q, toggle(q, "condition", w)); did.push(w); }
  if (f.operation && !hasConcern(q, "recent_operation")) { q = join(q, toggle(q, "injury", "recent_operation")); told("setup.more.operation"); }
  if (f.health_done) { q = join(q, answerHealth(q, yesOf(q))); more = null; if (!screenOf(q).slice(0, 6).includes(true)) told("setup.health.none"); }
  if (f.doctor_agreed !== undefined) { set({ doctor_agreed: f.doctor_agreed }); told(f.doctor_agreed ? "setup.more.agreed" : "setup.did.no_doctor"); }
  if (f.active !== undefined) { q = join(q, answerActive(q, f.active)); told(f.active ? "setup.active.yes" : "setup.active.no"); }

  if (f.medicines?.length) {
    const fresh: Medicine[] = f.medicines.filter((m) => !q.medicines.some((x) => x.name.toLowerCase() === m.name.toLowerCase())).map((m) => ({ id: newId(), name: m.name, ingredient: "", strength: null, times: m.times, food: m.food, active: true }));
    q = join(q, answerMedicines(q, [...q.medicines, ...fresh])); more = "medicines"; hour = fresh.findLast((m) => !m.times.length)?.id ?? null;
    for (const m of fresh) did.push([m.name, m.times.join(", ")].filter(Boolean).join(", "));
  } else if (f.times && hour) { const { times } = f; q = join(q, { medicines: q.medicines.map((m) => (m.id === hour ? { ...m, times } : m)) }); did.push(times.join(", ")); hour = null; }
  if (f.medicines_done) { q = join(q, answerMedicines(q, q.medicines)); more = null; hour = null; done.add("medicines"); if (!q.medicines.length) told("setup.medicines.none"); }

  if (f.name) { q = join(q, { name: f.name }); did.push(f.name); }
  if (f.birth_year && yearOf(String(f.birth_year)) !== "no") { q = join(q, { birth_year: f.birth_year }); did.push(String(f.birth_year)); if (tooYoung(f.birth_year)) done.add("about"); }
  if (f.skip) {
    if (asking === "medicine_time") hour = null; else if (asking === "health_more" || asking === "medicines_more") more = null;
    done.add(asking === "health_more" ? "health" : asking === "medicines_more" ? "medicines" : asking);
  }
  return { change: Object.fromEntries((["name", "birth_year", "setup", "concerns", "medicines"] as const).filter((k) => q[k] !== p[k]).map((k) => [k, q[k]])), asked: { done, more, hour }, did: did.join(". ") };
}

/** The answers that can be tapped, each with what it means. */
export function choices(asking: Asking, p: Profile, say: Say): { id: string; name: string; fill: Fill }[] {
  const list = <T extends string>(all: readonly T[], name: (x: T) => string, fill: (x: T) => Fill) => all.map((x) => ({ id: x, name: name(x), fill: fill(x) })), no = (key: WordKey, fill: Fill) => ({ id: "none", name: say(key), fill }), later = { id: "later", name: say("setup.skip"), fill: { skip: true } as Fill };
  const health = [0, 1, 2, 3, 4, 5].filter((n) => screenOf(p)[n] !== true).map((n) => ({ id: `q${n}`, name: say(`setup.health.${(n + 1) as 1}`), fill: { health: [n] } as Fill }));
  switch (asking) {
    case "goal": return list(["move", "stronger", "lose", "calm", "manage"] as const, (g) => say(`setup.goal.${g}`), (goal) => ({ goal }));
    case "time": return [[3, 20], [4, 30], [7, 10]].map(([days, minutes]) => ({ id: `${days}x${minutes}`, name: say("setup.did.time", { days, minutes }), fill: { days, minutes } }));
    case "place": return list(["home", "gym", "outside"] as const, (x) => say(`setup.place.${x}`), (place) => ({ place }));
    case "food": return list(["veg", "egg", "all", "jain", "vegan"] as const, (x) => say(`setup.food.${x}`), (food_type) => ({ food_type }));
    case "allergy": return [no("setup.did.none", { allergies: [] })];
    case "health": return [no("setup.health.none", { health_done: true }), ...health];
    case "health_more": return [no("setup.health.some", { health_done: true }), ...health];
    case "which": return [...list(WHICH, (w) => say(`setup.more.${w}`), (w) => ({ which: [w] })), later];
    case "where": return [...list(WHERE, (w) => bodyName(w, say), (w) => ({ where: [w] })), later];
    case "doctor": return [{ id: "yes", name: say("setup.more.agreed"), fill: { doctor_agreed: true } }, no("setup.did.no_doctor", { doctor_agreed: false })];
    case "active": return [{ id: "yes", name: say("setup.active.yes"), fill: { active: true } }, no("setup.active.no", { active: false })];
    case "medicines": return [no("setup.medicines.none", { medicines_done: true })];
    case "medicines_more": return [no("setup.did.all", { medicines_done: true })];
    case "person": return list(["woman", "man"] as const, (x) => say(`try.${x}`), (body) => ({ body }));
    default: return [later];
  }
}
