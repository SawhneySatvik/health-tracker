import type { Language } from "@taal/cards";
import type { Sign } from "@taal/rules";
import type { CoachCall, CoachState } from "../coach/types";

class Stopped extends Error {}
export interface TalkActions { open(): void; arrived(): void; send(text: string): void; danger(sign: Sign): void; close(): void; left(): void }
export interface Talk { state: CoachState; heard: string; reply: string; calls: readonly CoachCall[] }
export const AWAY: Talk = { state: "away", heard: "", reply: "", calls: [] };
const rules = () => Promise.all([import("@taal/rules"), import("@/coach/worse")]);

/** `set` changes what is on the screen, `cannot` is the one honest answer of a sample, and `mark` keeps a danger sign on this device. */
export interface Needs { set(change: (now: Talk) => Talk): void; language: Language; cannot: string; mark(sign: Sign): void; /** The sign whose help is on the screen. It is kept outside, so that another language doesn't forget it. */ shown: { sign: Sign | null } }
/** The sample talk itself, without the page. */
export function sampleTalk({ set, language, cannot, mark, shown }: Needs): TalkActions & { stop(): void } {
  let turn = 0;
  const show = (part: Partial<Talk>) => set((t) => ({ ...t, ...part }));
  /** Runs one turn, unless a newer one has begun. */
  const begin = () => { const mine = ++turn; return async (ms: number) => { await new Promise((r) => setTimeout(r, ms)); if (mine !== turn) throw new Stopped(); }; };
  const told = (run: Promise<void>) => run.catch((e: unknown) => { if (!(e instanceof Stopped)) throw e; });
  /** The help stays on the screen until the person closes it, or something worse comes. Every sign counts for the rest of the day, also one that isn't shown. */
  async function help(next: Sign) {
    mark(next); const [{ help }, { worse }] = await rules(); if (!worse(next, shown.sign)) return;
    shown.sign = next; const { words, call } = help(next, language, false); show({ state: "danger", reply: words, calls: call });
  }
  async function answer(wait: (ms: number) => Promise<void>, text: string) {
    if (!shown.sign) show({ state: "thinking", heard: `“${text}”`, reply: "" });
    const [{ sort }] = await rules(), sorted = sort(text, language);
    if (sorted.is === "danger") return help(sorted.sign);
    // Whom to call stays there, whatever is typed after it.
    if (shown.sign) return;
    await wait(500);
    show({ state: "listening", reply: cannot });
  }
  return {
    open: () => { begin(); shown.sign = null; set(() => ({ ...AWAY, state: "arriving" })); void rules(); },
    arrived: () => { if (!shown.sign) show({ state: "listening", reply: cannot }); },
    send: (text) => void told(answer(begin(), text)),
    danger: (next) => { begin(); void help(next); },
    close: () => { begin(); show({ state: "leaving" }); },
    left: () => set((t) => (t.state === "leaving" ? AWAY : t)),
    stop: () => void begin(),
  };
}
