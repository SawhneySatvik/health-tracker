import "server-only";
import { fixed, help, lowersSugar, sort, type Sign } from "@taal/rules";
import { whyResting, type Caller } from "@taal/sarvam-router";
import { router } from "@/server/router.ts";
import { modelCheck } from "@/server/safety.ts";
import { ask, known, thingsOf } from "./mark.ts";
import { resolve } from "./resolve.ts";
import type { Asked, Read, Thing } from "./shape.ts";

export type { Ask, Asked, Draft, Lines, Logged, Read, Usual } from "./shape.ts";

export interface Until { signal: AbortSignal; deadline: number }
/** `both` is false for words whose every part the second call is asked about elsewhere, at the same time. */
export type Check = Until & { both?: boolean };
/** What reading needs from the outside. The real one is Sarvam; tests use their own. */
export interface Outside {
  /** Throws when it can't tell. */ danger(words: string, u: Check): Promise<Sign | null>;
  /** Null when there is no real answer to read. */ mark(a: Asked, u: Until): Promise<Thing[] | null>;
}
/** Nobody waits longer than this for the danger check, or for the lines. */
const CHECK_BY = 5_000, READ_BY = 15_000;

export const sarvam = (caller: Caller): Outside => ({
  async danger(words, { both, ...u }) { return (await modelCheck(words, caller, u, "home", both)).sign; },
  async mark(a, u) {
    return (await marks(a, caller, u)).things;
  },
});

/** Asks for the marks, and once more when none came back for a sentence with words we know. */
export async function marks(a: Pick<Asked, "words" | "language" | "medicines">, caller: Caller, u: Partial<Until> = {}): Promise<{ things: Thing[] | null; credits: number; model: string }> {
  const one = async (again: boolean) => { const { value, trace } = await router().structureLog<unknown>(ask(a.words, a.language, a.medicines, again), caller, u); return { things: thingsOf(value), trace }; };
  let { things, trace } = await one(false), credits = trace.credits;
  // Without a key the router answers with an empty sample. That is not "you said nothing".
  if (trace.sample && !things.length) return { things: null, credits, model: trace.model };
  if (!things.length && known(a.words, a.language, a.medicines).length) { ({ things, trace } = await one(true)); credits += trace.credits; }
  return { things, credits, model: trace.model };
}

/** Turns what someone said into log lines. Danger first, always: until that check has passed, nothing else is given back. */
export async function readLog(a: Asked, caller: Caller, outside: Outside = sarvam(caller)): Promise<Read> {
  const words = a.words.trim(), said = { ...a, words }, inDanger = (sign: Sign): Read => { const h = help(sign, a.language, lowersSugar(a.medicines)); return { danger: { sign: h.sign, words: h.words, call: h.call } }; };
  const sorted = sort(words, a.language);
  if (sorted.is === "danger") return inDanger(sorted.sign);
  if (!words || sorted.is === "command") return { lines: [] };

  const stop = new AbortController(), start = Date.now();
  // Marked beside the check, to save time. Nobody sees it before the check has passed.
  const marking = outside.mark(said, { signal: stop.signal, deadline: start + READ_BY }).catch(() => null);
  try {
    const sign = await outside.danger(words, { signal: stop.signal, deadline: start + CHECK_BY });
    if (sign) { stop.abort(); return inDanger(sign); }
  } catch (e) {
    stop.abort(); const resting = whyResting(e);
    return { unread: true, checked: false, words: fixed("only_buttons", a.language), ...(resting && { resting }) };
  }
  const things = await marking;
  if (!things) return { unread: true, checked: true };
  const read = resolve(things, said);
  return "danger" in read ? inDanger(read.danger) : read;
}
