"use client";
import { lowersSugar, type Sign } from "@taal/rules";
import type { Entry } from "@taal/store";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { again, useAccount } from "@/device/account";
import { check, readDay, tellOver, type Question } from "@/device/evening";
import { standing } from "@/device/eveningNow";
import { forLesson } from "@/device/person";
import { heldBy, openTaal, useCards, useFood, useMinute, useTaal } from "@/device/taal";
import type { EveningShown, EveningTalk } from "@/evening/talk";
import type { EveningIs } from "@/evening/turn";
import type { LogLine } from "@/home-turn";
import { logLine } from "../home/real";
import { keepLines, together } from "../home/useTalk";
import { orEnglish } from "../shell/languages";
import { useWords } from "../shell/words";

/** One line of the draft, with its own yes. `ids` are what was written down for it. */
export interface Draft { id: number; line: LogLine; is: "open" | "yes" | "no"; ids: string[] }
type Day = { is: "reading" } | { is: "unread" } | { is: "lines"; drafts: Draft[]; ask: Question | null; left: string[] };
const nothing = () => () => {};
/** The talk's own code, its ear and its speaker. Fetched while the page is being read, because the sound has to be opened by the tap itself. */
const load = () => Promise.all([import("@/evening/talk"), import("@/evening/agent"), import("@/voice/mouth"), import("@/voice/ears")]);

/** Everything behind the evening page: may this person talk now, the talk, and the draft of the day that comes out of it. */
export function useEvening(onDanger: (sign: Sign) => void) {
  const { say, language } = useWords(), taal = useTaal(), cards = useCards(), food = useFood(), now = useMinute(), held = useMemo(() => heldBy(taal, cards, now), [taal, cards, now]);
  const { away, answer } = useAccount(true), looked = away || Boolean(answer), [is, setIs] = useState<EveningIs | "away" | null>(null);
  const [talk, setTalk] = useState<EveningTalk | null>(null), [day, setDay] = useState<Day | null>(null), [stuck, setStuck] = useState(false), open = useRef<EveningTalk | null>(null), count = useRef(0);
  const shown = useSyncExternalStore<EveningShown | null>(talk?.watch ?? nothing, () => talk?.shown ?? null, () => null);
  const latest = useRef({ held, food, say, language, onDanger }); useEffect(() => { latest.current = { held, food, say, language, onDanger }; });

  const ask = useCallback(async () => setIs(await standing()), []);
  // The account answers first: that is what renews the pass our server looks at.
  useEffect(() => { if (looked) void ask(); }, [looked, ask]); // eslint-disable-line react-hooks/set-state-in-effect
  useEffect(() => { void load().catch(() => {}); }, []);
  // Leaving the page ends the talk, and tells our server so.
  useEffect(() => { const leave = () => open.current?.close(); addEventListener("pagehide", leave); return () => { removeEventListener("pagehide", leave); leave(); }; }, []);

  const read = async (t: EveningTalk) => {
    const { held, language } = latest.current; if (!held || !t.told.length) return;
    setDay({ is: "reading" });
    const r = await readDay(t.told, held, orEnglish(language)); if (open.current !== t || t.shown.step === "danger") return;
    if (r.is === "danger") { setDay(null); return latest.current.onDanger(r.sign); }
    setDay(r.is === "unread" ? r : { ...r, drafts: together(r.lines).map((line) => ({ id: ++count.current, line, is: "open", ids: [] })) });
  };
  /** Must be called from a tap. */
  const begin = async () => {
    setStuck(false); setDay(null);
    const got = await load().catch(() => null); if (!got) return setStuck(true);
    const [{ EveningTalk }, { callAgent }, { Mouth }, { Ears }] = got; open.current?.close();
    const t = new EveningTalk({
      voice: () => new Mouth(), ears: (on) => new Ears(on), check,
      // The pass our server looks at lasts half an hour, and the page may have been open for longer.
      call: async (on, signal) => { await again().catch(() => false); signal.throwIfAborted(); return callAgent(on, latest.current.language === "hi" ? "Hindi" : "English", signal); },
      over: tellOver,
    });
    open.current = t; let was: EveningShown["step"] = "away";
    t.watch(() => {
      const { step, sign, ended } = t.shown; if (step === was) return; was = step;
      if (step === "danger" && sign) { setDay(null); latest.current.onDanger(sign); }
      if (step === "ended") { if (ended === "done" || ended === "out" || ended === "closed") setIs(ended); void read(t); }
    });
    setTalk(t); void t.begin();
  };

  const words = (l: LogLine) => logLine(l as unknown as Entry, { held: held!, dish: (id) => food.dishes[id] ?? id.replaceAll("_", " ") }, say).what;
  const change = (id: number, to: Partial<Draft>) => setDay((d) => (d?.is === "lines" ? { ...d, drafts: d.drafts.map((x) => (x.id === id ? { ...x, ...to } : x)) } : d));
  return {
    is, held, taal, talk, shown, day, stuck, begin, words, ask,
    readAgain: () => { if (open.current) void read(open.current); },
    lowersSugar: Boolean(held && (lowersSugar(held.profile.medicines) || forLesson(held).lowersSugar)),
    async yes(d: Draft) {
      if (d.is !== "open") return; change(d.id, { is: "yes" });
      const kept = await keepLines([{ ...d.line, sure: "said" }], "voice", (e) => logLine(e, { held: held!, dish: (id) => id }, say).what).catch(() => null);
      change(d.id, kept?.ids.length ? { ids: kept.ids } : { is: "open" });
    },
    no(d: Draft) { change(d.id, { is: "no" }); },
    async back(d: Draft) { const store = await openTaal(); for (const id of d.ids) await store.remove(id); change(d.id, { is: "open", ids: [] }); },
    /** An answer to the one thing that wasn't clear. Its lines wait for their own yes, like the others. */
    pick(lines: LogLine[]) { setDay((d) => (d?.is === "lines" ? { ...d, ask: null, drafts: [...d.drafts, ...together(lines).map((line): Draft => ({ id: ++count.current, line, is: "open", ids: [] }))] } : d)); },
  };
}
