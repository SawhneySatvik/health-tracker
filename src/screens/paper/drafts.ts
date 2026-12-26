// What a yes means, and what it leaves out. A paper by itself changes nothing: only these do, and only a tap calls them.
import { newId, type Medicine, type Profile } from "@taal/store";
import type { PaperMeals, PaperMedicine } from "@/paper-turn";
import { answerMedicines, screenOf } from "../setup/steps";

type Change = (now: Profile) => Partial<Profile>;
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
export const onList = (now: Pick<Profile, "medicines">, name: string) => now.medicines.some((m) => m.active && same(m.name, name));

/** The medicine a yes would add: its name, and nothing about how much or when. That is for the person to fill in from the strip. */
export const medicineOf = (m: PaperMedicine): Medicine => ({ id: newId(), name: m.name, ingredient: m.ingredient, strength: null, times: [], food: "any", active: true });
export const yes = (m: Medicine): Change => (now) => (onList(now, m.name) ? {} : answerMedicines(now, [...now.medicines, m]));
/** Takes a yes back. If nobody had answered the question about medicines before it, that is open again: taking one back doesn't say that there are none. */
export const back = (id: string, open: boolean): Change => (now) => {
  const left = now.medicines.filter((m) => m.id !== id), change = answerMedicines(now, left);
  return open && !left.length ? { ...change, setup: { ...change.setup, screen: screenOf(now).map((a, n) => (n === 6 ? null : a)) as unknown as NonNullable<Profile["setup"]["screen"]> } } : change;
};
/** The question whether they take any medicine has no answer yet. */
export const isOpen = (p: Profile) => screenOf(p)[6] === null;
/** What the person writes about one they said yes to. What the paper said is in it holds only for the name on the paper. */
export const fillIn = (id: string, more: Partial<Pick<Medicine, "name" | "strength" | "times" | "food">>): Change => (now) =>
  answerMedicines(now, now.medicines.map((m) => (m.id === id ? { ...m, ...more, ...(more.name !== undefined && !same(more.name, m.name) && { ingredient: "" }) } : m)));

export const yesMeals = (meals: PaperMeals): Change => (now) => ({ setup: { ...now.setup, meal_times: meals } });
export const backMeals = (before: Profile["setup"]["meal_times"]): Change => (now) => { const { meal_times: _, ...rest } = now.setup; return { setup: before === undefined ? rest : { ...rest, meal_times: before } }; };
