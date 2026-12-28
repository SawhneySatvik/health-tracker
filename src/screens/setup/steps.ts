// The order of the questions, and what each answer means. Everything is saved the moment it is given.
import { underAge } from "@/device/person";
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
/** Where to go on after leaving half way. Somebody whose year says they are under 18 comes back to that year, whatever else is answered. */
export const firstOpen = (p: Profile): Step => (tooYoung(p.birth_year) ? "about" : stepsFor(p).find((s) => !answered[s](p)) ?? "week");
/** The page that may be open now. Nothing that comes after the year is for somebody under 18, by whatever way they came to it. */
export const mayBe = (s: Step, p: Profile): Step => (tooYoung(p.birth_year) && STEPS.indexOf(s) > STEPS.indexOf("about") ? "about" : s);
export const isAnswered = (s: Step, p: Profile) => answered[s](p);
const COUNTED = STEPS.filter((s) => s !== "more");
/** For "3 of 10". What is only asked after a yes belongs to the question before it, so the number never grows on the way. */
export const placeOf = (s: Step) => ({ n: COUNTED.indexOf(s === "more" ? "health" : s) + 1, all: COUNTED.length });

type Change = Partial<Profile>;
const withScreen = (p: Profile, at: Record<number, boolean>): Screen => screenOf(p).map((a, n) => at[n] ?? a) as Screen;
const concern = (kind: Concern["kind"], what: string): Concern => ({ id: newId(), kind, what, state: "now" });

/** The illnesses that belong to one of the six by themselves. */
const OWN: Record<string, number | undefined> = { heart: 1, type_1_diabetes: 1, type_2_diabetes: 1, kidney: 1, high_blood_pressure: 2, pregnant: 3, just_gave_birth: 3, recent_operation: 4 };
/** The six health questions, answered together. What was ticked is a yes, and the rest are a no. */
export function answerHealth(p: Profile, yes: readonly number[]): Change {
  const screen = withScreen(p, Object.fromEntries([0, 1, 2, 3, 4, 5].map((n) => [n, yes.includes(n)])));
  // What follows from a yes by itself. The rest is asked on the next page. A no takes away what an earlier yes had added.
  const kept = p.concerns.filter((c) => (c.kind === "injury" ? screen[4] : OWN[c.what] === undefined || screen[OWN[c.what]!])), has = (w: string) => kept.some((c) => c.what === w);
  const more = [screen[2] && !has("high_blood_pressure") && concern("condition", "high_blood_pressure"), screen[3] && !has("pregnant") && concern("pregnancy", "pregnant"), screen[3] && !has("just_gave_birth") && concern("condition", "just_gave_birth")].filter((c): c is Concern => Boolean(c));
  // A doctor who agreed before has not heard of this one.
  const fresh = [1, 2, 3, 5].some((n) => screen[n] && screenOf(p)[n] !== true);
  return { setup: { ...p.setup, screen, ...(fresh && p.setup.doctor_agreed !== undefined && { doctor_agreed: false }) }, concerns: [...kept, ...more] };
}
/** The parts of the body that were named and still count. */
export const partsOf = (p: Profile): string[] => WHERE.filter((w) => p.concerns.some((c) => c.kind === "injury" && c.what === w && c.state !== "gone"));
/** The six answers with the parts that were named beside the fifth. Naming one is a yes to it, whatever its tick says. One that was named before and isn't now is taken off. */
export function answerHealthWith(p: Profile, yes: readonly number[], parts: readonly string[]): Change {
  const all = answerHealth(p, parts.length ? [...new Set([...yes, 4])] : yes), had = partsOf({ ...p, ...all });
  // One that was gone and hurts again begins anew. What was told in other words than these nine stays as it is.
  const kept = all.concerns!.filter((c) => c.kind !== "injury" || !(WHERE as readonly string[]).includes(c.what) || (c.state === "gone") !== parts.includes(c.what));
  return { ...all, concerns: [...kept, ...parts.filter((w) => !had.includes(w)).map((w) => concern("injury", w))] };
}

/** Which of the six are a yes so far. A part of the body that was named is a yes to the fifth, whatever its tick says. */
export const yesOf = (p: Profile): number[] => [0, 1, 2, 3, 4, 5].filter((n) => screenOf(p)[n] === true || (n === 4 && partsOf(p).length > 0));
/** A yes counts at once. The others stay as they were: silence is never a no, and nothing that was named before goes with it. */
export function answerYes(p: Profile, yes: readonly number[]): Change {
  const all = answerHealth(p, [...yesOf(p), ...yes]);
  return { setup: { ...all.setup!, screen: screenOf(p).map((a, n) => yes.includes(n) || a) as Screen }, concerns: [...p.concerns, ...all.concerns!.filter((c) => !p.concerns.some((o) => o.id === c.id))] };
}
/** The question that a named illness or place belongs to. What was told in other words than ours belongs to none. */
const questionOf = (c: Concern) => (c.kind === "allergy" ? undefined : (WHERE as readonly string[]).includes(c.what) ? 4 : OWN[c.what]);
/**
 * A tap on one of the six, kept the moment it is made, so that Back or a reload never loses it.
 * A tick that is taken away takes along what was named under it, and leaves its question open. Open counts as a yes until "none of these" or "that's all" is said.
 */
export function tickHealth(p: Profile, k: number): Change {
  if (!yesOf(p).includes(k)) return answerYes(p, [k]);
  return { setup: { ...p.setup, screen: screenOf(p).map((a, n) => (n === k ? null : a)) as Screen }, concerns: p.concerns.filter((c) => c.state === "gone" || questionOf(c) !== k) };
}
/** A tap on a part of the body: a yes to the fifth question, with the place. A second tap takes the place off, and the yes stays. */
export function tickPart(p: Profile, w: string): Change {
  const rest = (all: Concern[]) => all.filter((c) => c.kind !== "injury" || c.what !== w);
  if (partsOf(p).includes(w)) return { concerns: rest(p.concerns) };
  const { setup, concerns } = answerYes(p, [4]); return { setup, concerns: [...rest(concerns!), concern("injury", w)] };
}
/** "None of these", or "that's all of them": what isn't ticked is a no from now on. */
export const answerRest = (p: Profile): Change => answerHealthWith(p, yesOf(p), partsOf(p));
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
export const tooYoung = (year: number | null, now = new Date()) => underAge({ birth_year: year }, now);

/** The digits of what was typed. A phone set to one of our languages may type its own. */
export const digits = (typed: string) => typed.replace(/[\u0966-\u0d6f]/g, (d) => (/\p{Nd}/u.test(d) ? String((d.charCodeAt(0) & 15) - 6) : d)).replace(/\D/g, "");
/** A year somebody living can be born in, null for an empty box, or "no" for "12" and "1880". */
export function yearOf(typed: string, now = new Date()): number | null | "no" { const t = digits(typed), y = Number(t); return !t ? null : y >= 1900 && y <= now.getFullYear() ? y : "no"; }
