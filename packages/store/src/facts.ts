import { z } from "zod";

export const REALMS = ["home", "move", "food", "mind", "health"] as const;
export type Realm = (typeof REALMS)[number];
/** Always given to the coach, and kept only after a clear yes. */
export const ALWAYS = ["pain", "injury", "allergy", "condition", "medicine"] as const;
/** Given when there is room. */
export const SOMETIMES = ["like", "dislike", "habit", "worked"] as const;

const time = z.iso.datetime({ offset: true });
/** One thing the coach knows, as one line. The same as a row in the `facts` table. */
export const Fact = z.object({
  id: z.uuid(), realm: z.enum(REALMS), kind: z.enum([...ALWAYS, ...SOMETIMES]),
  /** Empty once removed, and so are the person's own words. */
  fact: z.string().min(1).max(200).nullable(), words: z.string().max(500).nullable(),
  state: z.enum(["asked", "kept", "replaced", "removed"]), replaces: z.uuid().nullable(),
  made_at: time, last_used: time.nullable(), until: time.nullable(),
});
export type Fact = z.infer<typeof Fact>;
export type Wish = { realm: Realm; kind: string; fact: string; words: string; replaces?: string | null; until?: string | null };

export type Remembered =
  /** `ask`: say "Shall I remember that?" and call `yes` or `forget` with the answer. */
  | { is: "new"; facts: Fact[]; fact: Fact; ask: boolean }
  | { is: "known"; id: string; ask: boolean }
  | { is: "refused"; why: "kind" | "private" | "length" | "nothing_to_replace" };

const plain = (s: string) => s.toLowerCase().normalize("NFKC").replace(/[\p{P}\p{S}\s]+/gu, " ").trim();
const live = (f: Fact) => f.state === "asked" || f.state === "kept";
/** Long numbers (phone, card, identity), e-mail, and passwords. A net for slips: what else must not be kept is up to the coach's own rules. */
const isPrivate = (s: string) => /(?:\d[\s-]?){9,}|\S+@\S+\.\S+|\b(password|passcode|otp|cvv|pin (?:is|code|number))\b/iu.test(s.normalize("NFKC"));

/** Checks a wish to remember, and gives back the facts as they would then be. Saves nothing by itself. */
export function remember(facts: Fact[], wish: Wish, made: { id: string; at: string }): Remembered {
  const kind = Fact.shape.kind.safeParse(wish.kind);
  if (!kind.success) return { is: "refused", why: "kind" };
  const text = wish.fact.trim();
  if (isPrivate(`${text} ${wish.words}`)) return { is: "refused", why: "private" };
  if (!text || text.length > 200) return { is: "refused", why: "length" };
  // Only looks inside its own realm, so a "known already" can never give away what was said in Mind.
  const near = facts.filter((f) => f.realm === wish.realm);
  const known = near.find((f) => live(f) && f.kind === kind.data && plain(f.fact ?? "") === plain(text));
  if (known) return { is: "known", id: known.id, ask: known.state === "asked" };
  if (wish.replaces && near.find((f) => f.id === wish.replaces)?.state !== "kept") return { is: "refused", why: "nothing_to_replace" };
  const ask = wish.realm === "health" || (ALWAYS as readonly string[]).includes(kind.data);
  const fact: Fact = { id: made.id, realm: wish.realm, kind: kind.data, fact: text, words: wish.words.slice(0, 500), state: "asked", replaces: wish.replaces ?? null, made_at: made.at, last_used: null, until: wish.until ?? null };
  const all = [...facts, fact];
  return ask ? { is: "new", facts: all, fact, ask } : { is: "new", facts: yes(all, fact.id), fact: { ...fact, state: "kept" }, ask };
}

/** The person said yes. The fact it replaces, if any, is put to rest. */
export function yes(facts: Fact[], id: string): Fact[] {
  const kept = facts.find((f) => f.id === id && f.state === "asked");
  return kept ? facts.map((f) => (f === kept ? { ...f, state: "kept" } : f.id === kept.replaces && live(f) ? { ...f, state: "replaced" } : f)) : facts;
}

/** Removes a fact and empties every version before and after it. A no to one only asked about leaves the older fact as it was. */
export function forget(facts: Fact[], id: string): Fact[] {
  const gone = new Set<string>();
  const drop = (f: Fact | undefined) => {
    if (!f || f.state === "removed" || gone.has(f.id)) return;
    gone.add(f.id);
    if (f.state !== "asked") drop(facts.find((x) => x.id === f.replaces));
    facts.filter((x) => x.replaces === f.id).forEach(drop);
  };
  drop(facts.find((f) => f.id === id));
  return facts.map((f) => (gone.has(f.id) ? { ...f, state: "removed", fact: null, words: null } : f));
}

/** What the coach may read outside Mind: the health facts, always and all of them, then the rest, latest used first, up to 12 together. */
export function forCoach(facts: Fact[], now: Date | number, most = 12): { always: Fact[]; worth: Fact[] } {
  return pick(facts.filter((f) => f.realm !== "mind"), now, most);
}
/** Shared with Mind's own path. It does no filtering by realm: use `forCoach`. */
export function pick(facts: Fact[], now: Date | number, most: number) {
  const at = (f: Fact) => Math.max(Date.parse(f.made_at), f.last_used ? Date.parse(f.last_used) : 0);
  const good = facts.filter((f) => f.state === "kept" && f.fact && (!f.until || Date.parse(f.until) > +now)).sort((a, b) => at(b) - at(a));
  const always = good.filter((f) => (ALWAYS as readonly string[]).includes(f.kind));
  return { always, worth: good.filter((f) => !always.includes(f)).slice(0, Math.max(0, most - always.length)) };
}
