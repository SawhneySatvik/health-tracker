import "server-only";
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { lentWords, type LendNumber } from "@/lend-turn.ts";
import { codeOf } from "@/server/who.ts";

// The number a speaker reads aloud. It proves that the sound was made now, for this account, and isn't an old recording of someone.

type Env = Record<string, string | undefined>;
const LASTS = 10 * 60_000, DIGITS = 4;
interface Names { speaker: string; person: string; language: string }
export interface Reading extends Names { number: string; /** As it stood on the screen. */ sentence: string; /** Stands for this number in the record, where it counts once. */ mark: string; until: number }

const sign = (body: string, id: string, env: Env) => createHmac("sha256", createHash("sha256").update(`taal lent voice ${env.SUPABASE_SECRET_KEY}`).digest()).update(`${codeOf(id)}\n${body}`).digest("base64url");
/** No zero, and no digit twice, so that what is said can be told apart from what is heard twice. */
function number(): string { const left = [..."123456789"]; return Array.from({ length: DIGITS }, () => left.splice(randomInt(left.length), 1)[0]).join(""); }

/** Read digit by digit, by people and by machines. */
const spaced = (n: string) => [...n].join(" ");
export const sentenceFor = (n: Names, digits: string) => lentWords(n.language)!.yes.replace("{speaker}", () => n.speaker).replace("{person}", () => n.person).replace("{number}", () => spaced(digits));

export function numberFor(id: string, { speaker, person, language }: Names, env: Env = process.env, now = Date.now()): LendNumber {
  const n = number(), until = now + LASTS, sentence = sentenceFor({ speaker, person, language }, n);
  const body = Buffer.from(JSON.stringify({ speaker, person, language, number: n, sentence, until, once: randomBytes(9).toString("base64url") })).toString("base64url");
  return { ticket: `${body}.${sign(body, id, env)}`, number: n, sentence, until };
}
/** What was to be read, or null for a ticket that is changed, old or someone else's. */
export function readingOf(ticket: string, id: string, env: Env = process.env, now = Date.now()): Reading | null {
  const [, body, mark] = /^([\w-]{40,4000})\.([\w-]{43})$/.exec(ticket) ?? []; if (!body || !env.SUPABASE_SECRET_KEY) return null;
  if (!timingSafeEqual(Buffer.from(mark), Buffer.from(sign(body, id, env)))) return null;
  const { speaker, person, language, number, sentence, until } = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Reading;
  return until > now && until <= now + LASTS ? { speaker, person, language, number, sentence, until, mark } : null;
}
