import { z } from "zod";
import { Council, KeptIdea, PlannedMeal, QUIET } from "./council.ts";
import { ALWAYS, Fact, REALMS, SOMETIMES } from "./facts.ts";
import { PlanItem } from "./plan.ts";
import { Concern, Mark, Medicine, NOBODY, Profile, Setup, type Screen } from "./profile.ts";

/**
 * Everything a second device needs besides the logs, cut into small things that each change on their own: one field of the setup, one health
 * answer, one medicine, one day of the plan. Of two changes made apart, the newer one wins for that thing alone. So a new time for a medicine
 * on the phone never undoes a "stop" on the laptop.
 */
export interface Known { profile: Profile; plan: PlanItem[]; facts: Fact[]; council: Council; meals: PlannedMeal[]; later: Record<string, string[]> }
export const NOTHING: Known = { profile: NOBODY, plan: [], facts: [], council: QUIET, meals: [], later: {} };

/** "medicine 0198…" and its value. A thing that isn't in the list isn't there, or was taken away. */
export type Items = Map<string, unknown>;
export const keyOf = (kind: string, id: string) => `${kind} ${id}`;
export const partsOf = (key: string): [kind: string, id: string] => { const at = key.indexOf(" "); return [key.slice(0, at), key.slice(at + 1)]; };

const { screen: _screen, ...fields } = Setup.shape;
const about = { name: Profile.shape.name.unwrap(), birth_year: Profile.shape.birth_year.unwrap(), talk_level: Profile.shape.talk_level, look: Profile.shape.look.unwrap(), ready_at: Profile.shape.ready_at.unwrap() };
type About = keyof typeof about;
const named = <T extends object>(kind: string, shapes: T) => Object.fromEntries(Object.entries(shapes).map(([id, shape]) => [`${kind}.${id}`, shape as z.ZodType]));
/** The strict shape of each thing. The database holds the same ones, and a test compares the two. A thing with no shape here, such as a fact from Mind, never leaves the device. */
export const SHAPES: Record<string, z.ZodType> = {
  ...named("about", about), ...named("setup", fields),
  answer: z.boolean(), concern: Concern, medicine: Medicine, mark: Mark,
  fact: Fact.extend({ realm: z.enum(REALMS).exclude(["mind"]), kind: z.enum([...ALWAYS, ...SOMETIMES]), fact: z.string().min(1).max(200), state: z.enum(["asked", "kept", "replaced"]) }),
  day: z.array(PlanItem).max(60), meal: PlannedMeal, idea: KeptIdea, council: z.array(z.string()).max(400), asked: z.array(z.string()).max(20),
};
export const shapeOf = (key: string): z.ZodType | undefined => { const [kind, id] = partsOf(key); return SHAPES[kind] ?? SHAPES[`${kind}.${id}`]; };

const same = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const x = Object.entries(a).filter(([, v]) => v !== undefined), y = b as Record<string, unknown>;
  return x.length === Object.values(b).filter((v) => v !== undefined).length && x.every(([k, v]) => same(v, y[k]));
};

export function itemsOf({ profile: p, plan, facts, council, meals, later }: Known): Items {
  const all: Items = new Map(), put = (kind: string, id: string, value: unknown) => { if (value !== undefined) all.set(keyOf(kind, id), value); };
  for (const f of Object.keys(about) as About[]) if (!same(p[f], NOBODY[f])) put("about", f, p[f]);
  for (const f of Object.keys(fields) as (keyof typeof fields)[]) put("setup", f, p.setup[f]);
  p.setup.screen?.forEach((a, n) => { if (a !== null) put("answer", String(n), a); });
  for (const c of p.concerns) put("concern", c.id, c);
  for (const m of p.medicines) put("medicine", m.id, m);
  for (const m of p.marks) put("mark", m.kind, m);
  for (const f of facts) if (f.state !== "removed") put(f.realm === "mind" ? "mind" : "fact", f.id, f);
  for (const i of plan) { const day = all.get(keyOf("day", i.day)) as PlanItem[] | undefined; if (day) day.push(i); else put("day", i.day, [i]); }
  for (const m of meals) put("meal", `${m.day} ${m.slot}`, m);
  for (const i of council.ideas) put("idea", i.id, i);
  for (const f of ["tried", "seen"] as const) if (council[f].length) put("council", f, council[f]);
  for (const [id, days] of Object.entries(later)) put("asked", id, days);
  return all;
}

/** Puts the things back together. Facts that were removed stay as they are on this device: empty, and never sent. */
function whole(all: Items, was: Known): Known {
  const of = <T,>(kind: string) => [...all].flatMap(([key, v]) => { const [k, id] = partsOf(key); return k === kind ? [[id, v] as [string, T]] : []; }), values = <T,>(kind: string) => of<T>(kind).map(([, v]) => v);
  const answers = Object.fromEntries(of<boolean>("answer")), screen = Object.keys(answers).length || was.profile.setup.screen ? { screen: Array.from({ length: 8 }, (_, n) => answers[n] ?? null) as Screen } : {};
  const husks = was.facts.filter((f) => f.state === "removed" && !all.has(keyOf("fact", f.id)));
  return {
    profile: { ...NOBODY, ...Object.fromEntries(of("about")), setup: { ...Object.fromEntries(of("setup")), ...screen }, concerns: values("concern"), medicines: values("medicine"), marks: values("mark") },
    plan: of<PlanItem[]>("day").sort(([a], [b]) => a.localeCompare(b)).flatMap(([, items]) => items),
    facts: [...values<Fact>("fact"), ...values<Fact>("mind"), ...husks].sort((a, b) => a.made_at.localeCompare(b.made_at)),
    council: { tried: (all.get("council tried") as string[]) ?? [], seen: (all.get("council seen") as string[]) ?? [], ideas: values("idea") },
    meals: values<PlannedMeal>("meal").sort((a, b) => a.day.localeCompare(b.day)), later: Object.fromEntries(of<string[]>("asked")),
  };
}

/** What changed between two versions. `undefined` means taken away. */
export function changesBetween(before: Items, after: Items): Items {
  const changes: Items = new Map();
  for (const [key, v] of after) if (!before.has(key) || !same(before.get(key), v)) changes.set(key, v);
  for (const key of before.keys()) if (!after.has(key)) changes.set(key, undefined);
  return changes;
}
/** Only what changed is put in, so whatever else happened meanwhile stays. */
export function withChanges(now: Known, changes: Items): Known {
  if (!changes.size) return now;
  const all = itemsOf(now); let facts = now.facts;
  for (const [key, v] of changes) {
    if (v !== undefined) { all.set(key, v); continue; }
    all.delete(key);
    const [kind, id] = partsOf(key);
    if (kind === "fact" || kind === "mind") facts = facts.map((f) => (f.id === id ? { ...f, state: "removed", fact: null, words: null } : f));
  }
  return whole(all, { ...now, facts });
}

export const plain = (s: string | null | undefined) => (s ?? "").toLowerCase().normalize("NFKC").replace(/[\p{P}\p{S}\s]+/gu, " ").trim();
/** Two that say exactly the same thing, given on two devices before they were joined. One is taken out, on every device the same one, and nothing is lost by it. */
export function twins({ profile: p, facts }: Known): Items {
  const out: Items = new Map(), first = <T extends { id: string }>(kind: string, all: T[], what: (x: T) => unknown[]) => {
    const seen = new Map<string, string>();
    for (const x of [...all].sort((a, b) => a.id.localeCompare(b.id))) { const says = JSON.stringify(what(x)); if (seen.has(says)) out.set(keyOf(kind, x.id), undefined); else seen.set(says, x.id); }
  };
  first("medicine", p.medicines, (m) => [plain(m.name), plain(m.strength), [...m.times].sort(), m.food, m.active]);
  first("concern", p.concerns, (c) => [c.kind, plain(c.what), c.side ?? "", c.state]);
  first("fact", facts.filter((f) => f.state === "kept" && f.realm !== "mind"), (f) => [f.realm, f.kind, plain(f.fact), f.until]);
  return out;
}
/** The same name given twice with something different about it, such as another time. Both stay, and the person is told. */
export const namesakes = (all: Medicine[]) => all.filter((m) => m.active && all.some((o) => o.id < m.id && o.active && plain(o.name) === plain(m.name)));
/** A day planned again here, while something on it was ticked off there. The newer plan stands, and what was done stays done. */
export function withDone(newer: PlanItem[], older: PlanItem[]): PlanItem[] {
  const done = older.filter((i) => i.state === "done"), is = (a: PlanItem) => (b: PlanItem) => a.id === b.id || (a.kind === b.kind && a.what === b.what);
  const left = newer.map((i) => { const d = i.state === "done" ? undefined : done.find(is(i)); return d ? { ...i, state: "done" as const, entry_id: d.entry_id } : i; });
  return [...done.filter((d) => !newer.some(is(d))), ...left];
}
export { same };
