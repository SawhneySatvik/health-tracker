// What the coach remembers from a talk. The rules for what may be kept are in @taal/store. Mind has no way in here.
import { covers } from "@taal/rules";
import { forCoach, forget, remember, yes, type DeviceStore, type Fact } from "@taal/store";
import type { HomeEvent } from "@/home-turn";
import type { Say } from "@/screens/shell/words";
import type { Held } from "./person";
import { tellTaal } from "./taal";

type Worth = Extract<HomeEvent, { is: "remember" }>;
export const known = (facts: Fact[], now: Date): string[] => { const { always, worth } = forCoach(facts, now); return [...always, ...worth].map((f) => f.fact!).slice(0, 40); };

/** The foods an allergy is about, in words the food rules know. When none is known, the words as they were said: then no dish is suggested unless it is sure. */
export function allergens(words: string): string[] {
  const each = words.toLowerCase().normalize("NFKC").split(/[^\p{L}\p{M}]+/u).filter((w) => w.length > 2), found = [...new Set(each.filter((w) => covers(w)))];
  return found.length ? found : [words.slice(0, 60)];
}

/** Keeps it, or hands back the question. An allergy also goes to the food rules, so that saying yes changes what is suggested. */
export async function rememberIt(store: DeviceStore, it: Worth, realm: "move" | "food" | "mind" | "health", held: () => Held, say: Say): Promise<{ words: string; yes?: () => Promise<string>; back: () => Promise<void> } | null> {
  if (realm === "mind") return null;
  const made = remember(store.facts(), { realm: it.kind === "allergy" ? "food" : ["injury", "condition"].includes(it.kind) ? "health" : realm, kind: it.kind, fact: it.fact, words: it.words }, { id: crypto.randomUUID(), at: new Date().toISOString() });
  if (made.is === "refused" || (made.is === "known" && !made.ask)) return null;
  const id = made.is === "known" ? made.id : made.fact.id;
  if (made.is === "new") await store.saveFacts(made.facts);
  const back = async () => { await store.saveFacts(forget(store.facts(), id)); };
  if (!made.ask) return { words: say("talk.remembered", { fact: it.fact }), back };
  return {
    words: say("talk.remember", { fact: it.fact }), back,
    async yes() {
      await store.saveFacts(yes(store.facts(), id));
      if (it.kind !== "allergy") return say("talk.remembered.health", { fact: it.fact });
      const what = allergens(it.words);
      await tellTaal((p) => ({ concerns: [...p.concerns, ...what.filter((w) => !p.concerns.some((c) => c.kind === "allergy" && c.what === w && c.state !== "gone")).map((w) => ({ id: crypto.randomUUID(), kind: "allergy" as const, what: w, state: "now" as const }))] }), held());
      return say("talk.remembered.food", { fact: what.join(", ") });
    },
  };
}
