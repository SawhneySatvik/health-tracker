"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useField } from "@/field";
import type { CoachCall, CoachState } from "../coach";
import { useWords } from "../shell/words";

class Stopped extends Error {}
interface TalkActions { open(): void; arrived(): void; send(text: string): void; slower(): void; close(): void; left(): void }
interface Talk { state: CoachState; heard: string; reply: string; did: string; calls: readonly CoachCall[] }
const AWAY: Talk = { state: "away", heard: "", reply: "", did: "", calls: [] };

/**
 * A talk written in advance, so the orb can be seen working before the real coach is joined to it. Nothing is
 * recorded or sent. Typed text is still checked for danger on this device, because someone may mean it.
 */
export function useSampleTalk(listens: boolean): { talk: Talk; actions: TalkActions } {
  const field = useField(), { say, language } = useWords(), [talk, setTalk] = useState<Talk>(AWAY);
  const turn = useRef(0);
  useEffect(() => () => { turn.current++; }, []);

  const actions = useMemo<TalkActions>(() => {
    const show = (part: Partial<Talk>) => setTalk((t) => ({ ...t, ...part }));
    /** Runs one turn, unless a newer one has begun. */
    const begin = () => { const mine = ++turn.current; return async (ms: number) => { await new Promise((r) => setTimeout(r, ms)); if (mine !== turn.current) throw new Stopped(); }; };
    const told = (run: Promise<void>) => run.catch((e: unknown) => { if (!(e instanceof Stopped)) throw e; });
    const speak = async (wait: (ms: number) => Promise<void>, key: "heard" | "reply", text: string, ms: number) => {
      const words = text.split(" ");
      for (let i = 1; i <= words.length; i++) { show({ [key]: words.slice(0, i).join(" ") }); await wait(ms); }
    };

    async function script(wait: (ms: number) => Promise<void>) {
      show({ state: "listening" });
      await wait(700);
      await speak(wait, "heard", say("sample.talk.heard"), 170);
      show({ state: "thinking" });
      await wait(1200);
      show({ state: "speaking" });
      await speak(wait, "reply", say("sample.talk.reply"), 200);
      field?.speed(0.45);
      show({ state: "showing", did: say("sample.talk.did") });
      await wait(2600);
      show({ state: "listening" });
    }
    async function answer(wait: (ms: number) => Promise<void>, text: string) {
      show({ state: "thinking", heard: `“${text}”`, reply: "", did: "" });
      const { sort, help } = await import("@taal/rules");
      const sorted = sort(text, language);
      if (sorted.is === "danger") { const { words, call } = help(sorted.sign, language, false); return show({ state: "danger", reply: words, calls: call }); }
      await wait(700);
      show({ state: "speaking" });
      await speak(wait, "reply", say("sample.talk.cannot"), 130);
      show({ state: "listening" });
    }

    return {
      open: () => { begin(); setTalk({ ...AWAY, state: "arriving" }); void import("@taal/rules"); },
      arrived: () => { if (listens) void told(script(begin())); else show({ state: "listening" }); },
      send: (text: string) => void told(answer(begin(), text)),
      slower: () => { const wait = begin(); field?.speed(0.3); show({ state: "showing", did: say("sample.talk.slower") }); void told(wait(2400).then(() => show({ state: "listening" }))); },
      close: () => { begin(); field?.speed(1); show({ state: "leaving" }); },
      left: () => setTalk((t) => (t.state === "leaving" ? AWAY : t)),
    };
  }, [field, language, listens, say]);
  return { talk, actions };
}
