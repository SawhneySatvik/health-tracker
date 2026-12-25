import "server-only";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { readCard, readWords, speak, type Card, type Language } from "@taal/cards";

const FOLDERS = ["content/moves", "content/breaths"];
const kept = new Map<string, Card>();
const files = () => FOLDERS.flatMap((f) => readdirSync(join(/* turbopackIgnore: true */ process.cwd(), f)).map((n) => ({ folder: f, name: n })));

/** Every card there is, by id. A card is `<id>.yaml`; its words in Hindi are `<id>.hi.yaml`. */
export const ids = (): string[] => files().filter((f) => /^[a-z0-9_]+\.yaml$/.test(f.name)).map((f) => f.name.slice(0, -5));

/** One card, in one language. An id nobody wrote a card for gives null. */
export function card(id: string, language: Language = "en"): Card | null {
  const key = `${id}.${language}`;
  if (kept.has(key)) return kept.get(key)!;
  const all = files(), at = all.find((f) => f.name === `${id}.yaml`);
  if (!at) return null;
  const read = (name: string) => readFileSync(join(process.cwd(), at.folder, name), "utf8");
  const plain = readCard(read(`${id}.yaml`), id), local = `${id}.${language}.yaml`;
  const done = speak(plain, language, all.some((f) => f.name === local) ? readWords(read(local), plain, local) : null);
  if (process.env.NODE_ENV === "production") kept.set(key, done);
  return done;
}
