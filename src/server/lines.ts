import "server-only";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { everyLine, type Taught } from "@/coach/lines.ts";
import { tipsOf } from "@/coach/tips.ts";
import { cards } from "./cards.ts";
import { BACKUP, VOICE } from "./coach/voices.ts";
import { router } from "./router.ts";

const known = new Map<Taught, Set<string>>();
/** Only words we wrote ourselves can be asked for here, so nobody can make the coach say theirs. */
export function isOurs(words: string, l: Taught): boolean {
  let all = known.get(l);
  if (!all) { all = new Set([...everyLine(cards(l), l), ...cards(l).flatMap((c) => tipsOf(c, l))]); if (process.env.NODE_ENV === "production") known.set(l, all); }
  return all.has(words);
}

const making = new Map<string, Promise<Uint8Array<ArrayBuffer>>>();
/** Says one of the coach's lines, once. On our own machine it is kept in `.lines`; on the live site the network in front of us keeps it. */
export function lineSound(words: string, l: Taught, caller: Parameters<ReturnType<typeof router>["speak"]>[1]): Promise<Uint8Array<ArrayBuffer>> {
  const name = createHash("sha256").update(`${VOICE[l]}:${words}`).digest("hex").slice(0, 16), at = join(/* turbopackIgnore: true */ process.cwd(), ".lines", l, `${name}.wav`), kept = !process.env.VERCEL;
  const make = async () => {
    if (kept) { const old = await readFile(at).catch(() => null); if (old) return new Uint8Array(old); }
    const { value, trace } = await router().speak(words, caller, { language: l, voice: VOICE[l], backup: BACKUP }), sound = new Uint8Array(Buffer.from(value.base64, "base64"));
    if (kept && !trace.sample && !trace.fallback) { await mkdir(dirname(at), { recursive: true }); await writeFile(at, sound); }
    return sound;
  };
  const now = making.get(at) ?? make().finally(() => making.delete(at));
  making.set(at, now);
  return now;
}
