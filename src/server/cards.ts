import "server-only";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { readCard, readWords, speak, type Card, type Language } from "@taal/cards";
import { allSaid, isApproved, isLive, onlyTo } from "./approved.ts";

const FOLDERS = ["content/moves", "content/breaths"];
const kept = new Map<string, Card>();
const files = () => FOLDERS.flatMap((f) => readdirSync(join(/* turbopackIgnore: true */ process.cwd(), f)).map((n) => ({ folder: f, name: n })));

const written = (): string[] => files().filter((f) => /^[a-z0-9_]+\.yaml$/.test(f.name)).map((f) => f.name.slice(0, -5));
/** The movements that were said yes to, as they are now. */
const approved = (): Set<string> => {
  if (yeses) return yeses;
  const said = allSaid(), found = new Set(written().filter((id) => said[id]?.say === "yes" && isApproved(read(id, "en")!, said)));
  if (process.env.NODE_ENV === "production") yeses = found; // the files can't change while the live site runs
  return found;
};
let yeses: Set<string> | null = null;

/** Every card there is, by id. A card is `<id>.yaml`; its words in Hindi are `<id>.hi.yaml`. The live site has only the ones that were approved. */
export const ids = (): string[] => { if (!isLive()) return written(); const yes = approved(); return written().filter((id) => yes.has(id)); };

/** One card, in one language. An id nobody wrote a card for gives null, and so does one that isn't approved on the live site. */
export function card(id: string, language: Language = "en"): Card | null {
  if (!isLive()) return read(id, language);
  const yes = approved(), c = yes.has(id) ? read(id, language) : null, own = spoken(id, language);
  // A lesson in a language never leads to a movement that has no words in it. One that has none itself is given in English, whole.
  return c && onlyTo(c, (x) => yes.has(x) && (!own || spoken(x, language)));
}
function read(id: string, language: Language): Card | null {
  const key = `${id}.${language}`;
  if (kept.has(key)) return kept.get(key)!;
  const all = files(), at = all.find((f) => f.name === `${id}.yaml`);
  if (!at) return null;
  const text = (name: string) => readFileSync(join(/* turbopackIgnore: true */ process.cwd(), at.folder, name), "utf8");
  const plain = readCard(text(`${id}.yaml`), id), local = `${id}.${language}.yaml`;
  const done = speak(plain, language, all.some((f) => f.name === local) ? readWords(text(local), plain, local) : null);
  if (process.env.NODE_ENV === "production") kept.set(key, done);
  return done;
}

/** The words of a card are there in this language. */
const spoken = (id: string, language: Language) => { if (language === "en") return true; const all = names ?? new Set(files().map((f) => f.name)); if (process.env.NODE_ENV === "production") names = all; return all.has(`${id}.${language}.yaml`); };
let names: Set<string> | null = null;
/**
 * Every card in one language. While we work, one that is half written is left out; a build stops on it.
 * On the live site one without words in this language is left out too, so that nobody gets half a lesson in English.
 */
export function cards(language: Language = "en"): Card[] {
  const here = new Set(ids().filter((id) => !isLive() || spoken(id, language)));
  return [...here].flatMap((id) => {
    try { const c = card(id, language); return c ? [isLive() ? onlyTo(c, (x) => here.has(x)) : c] : []; }
    catch (e) { if (process.env.NODE_ENV === "production") throw e; console.warn(`Left out ${id}: ${(e as Error).message.slice(0, 120)}`); return []; }
  });
}
