// The order of the questions, and what each answer means. Everything is saved the moment it is given.
import { medicineRow } from "@taal/rules";
import { WHERE, WHICH } from "@/setup-turn";
import { newId, type Concern, type Medicine, type Profile, type Screen } from "@taal/store";

export { WHERE, WHICH };
export const STEPS = ["goal", "time", "place", "food", "health", "more", "active", "medicines", "about", "person", "week"] as const;
export type Step = (typeof STEPS)[number];
const OPEN: Screen = [null, null, null, null, null, null, null, null];
export const screenOf = (p: Profile): Screen => p.setup.screen ?? OPEN;

/** Yes to any of these means gentle moves until a doctor has agreed. */
export const needsDoctor = (p: Profile) => [1, 2, 3, 5].some((n) => screenOf(p)[n] === true);
const needsMore = (p: Profile) => screenOf(p)[1] === true || screenOf(p)[4] === true || needsDoctor(p);
export const stepsFor = (p: Profile): Step[] => STEPS.filter((s) => s !== "more" || needsMore(p));

const answered: Record<Step, (p: Profile) => boolean> = {
  goal: (p) => Boolean(p.setup.goal), time: (p) => Boolean(p.setup.days && p.setup.minutes), place: (p) => Boolean(p.setup.place), food: (p) => Boolean(p.setup.food_type),
  health: (p) => screenOf(p).slice(0, 6).every((a) => a !== null), more: (p) => p.concerns.some((c) => c.kind !== "allergy") || p.setup.doctor_agreed !== undefined,
  active: (p) => screenOf(p)[7] !== null, medicines: (p) => screenOf(p)[6] !== null, about: (p) => Boolean(p.name || p.birth_year), person: (p) => Boolean(p.look), week: () => false,
};
/** Where to go on after leaving half way. */
export const firstOpen = (p: Profile): Step => stepsFor(p).find((s) => !answered[s](p)) ?? "week";
export const isAnswered = (s: Step, p: Profile) => answered[s](p);

type Change = Partial<Profile>;
const withScreen = (p: Profile, at: Record<number, boolean>): Screen => screenOf(p).map((a, n) => at[n] ?? a) as Screen;
const concern = (kind: Concern["kind"], what: string): Concern => ({ id: newId(), kind, what, state: "now" });

/** The six health questions, answered together. What was ticked is a yes, and the rest are a no. */
export function answerHealth(p: Profile, yes: readonly number[]): Change {
  const screen = withScreen(p, Object.fromEntries([0, 1, 2, 3, 4, 5].map((n) => [n, yes.includes(n)])));
  // What follows from a yes by itself. The rest is asked on the next page. A no takes away what an earlier yes had added.
  const own: Record<string, number> = { heart: 1, type_1_diabetes: 1, type_2_diabetes: 1, kidney: 1, high_blood_pressure: 2, pregnant: 3, just_gave_birth: 3, recent_operation: 4 };
  const kept = p.concerns.filter((c) => (c.kind === "injury" ? screen[4] : own[c.what] === undefined || screen[own[c.what]])), has = (w: string) => kept.some((c) => c.what === w);
  const more = [screen[2] && !has("high_blood_pressure") && concern("condition", "high_blood_pressure"), screen[3] && !has("pregnant") && concern("pregnancy", "pregnant"), screen[3] && !has("just_gave_birth") && concern("condition", "just_gave_birth")].filter((c): c is Concern => Boolean(c));
  // A doctor who agreed before has not heard of this one.
  const fresh = [1, 2, 3, 5].some((n) => screen[n] && screenOf(p)[n] !== true);
  return { setup: { ...p.setup, screen, ...(fresh && p.setup.doctor_agreed !== undefined && { doctor_agreed: false }) }, concerns: [...kept, ...more] };
}
export const answerActive = (p: Profile, yes: boolean): Change => ({ setup: { ...p.setup, screen: withScreen(p, { 7: yes }) } });

/** Puts a concern on, or takes it off. */
export function toggle(p: Profile, kind: Concern["kind"], what: string): Change {
  return { concerns: p.concerns.some((c) => c.what === what && c.kind === kind) ? p.concerns.filter((c) => c.what !== what || c.kind !== kind) : [...p.concerns, concern(kind, what)] };
}
export const hasConcern = (p: Profile, what: string) => p.concerns.some((c) => c.what === what && c.state !== "gone");

const NONE = /^(no|none|nothing|nope|nil|na|नहीं|कुछ नहीं|कोई नहीं)$/i;
/** "peanuts, milk" as two allergies. */
export function answerAllergies(p: Profile, text: string): Change {
  const said = [...new Set(text.split(/[,;\n]| and | और /).map((w) => w.trim().slice(0, 80)).filter((w) => w && !NONE.test(w)))], old = p.concerns.filter((c) => c.kind === "allergy");
  return { concerns: [...p.concerns.filter((c) => c.kind !== "allergy"), ...said.map((w) => old.find((c) => c.what === w) ?? concern("allergy", w))] };
}

/** Question 7 answers itself: any medicine for sugar, heart or blood pressure, and any we don't know, is a yes. */
export function answerMedicines(p: Profile, medicines: Medicine[]): Change {
  const yes = medicines.some((m) => { const row = medicineRow(m); return m.active && (!row || row.condition !== null); });
  return { medicines, setup: { ...p.setup, screen: withScreen(p, { 6: yes }) } };
}
export const tooYoung = (year: number | null, now = new Date()) => year !== null && now.getFullYear() - year < 18;
