"use client";
import { sort } from "@taal/rules";
import { dayOf } from "@taal/store";
import { useEffect, useRef, useState } from "react";
import type { ToldDay, Why } from "@/catchup-turn";
import { hearPiece, Pieces, readTold, type Shown } from "@/device/catchup";
import type { Recorder } from "@/device/catchup-mic";
import { usualOf } from "@/device/logs";
import { forLesson, type Held } from "@/device/person";
import { openTaal } from "@/device/taal";
import type { LogLine } from "@/home-turn";
import { keepLines } from "../home/useTalk";
import { orEnglish } from "../shell/languages";

/** One day on the page. Only a yes writes it down, and `kept` holds what can be taken back. */
export interface Card { id: number; day: string; lines: { line: LogLine; off: boolean }[]; ask: ToldDay["ask"]; left: string[]; kept: string[] | null; busy: boolean; failed: boolean }
export interface Doubt { id: number; why: Why; words: string; maybe?: string[]; busy: boolean; failed: boolean }
export type Trouble = "nothing" | "unread" | "offline" | "resting" | "lost" | "long" | "some" | "refused" | "missing";
export type Step = "start" | "type" | "waiting" | "talk" | "reading" | "days" | Trouble;

/** More letters than this ask for so many danger checks at once that a minute can run out of places for them. */
const LONG = 600;
const NONE: Shown = { words: "", waiting: 0, failed: 0, stopped: null };
/** The talk about missed days, from the first word to the last yes. Everything lives in this page until then: nothing is stored, and closing it forgets all of it. */
export function useCatchUp({ held, language, online, words, onDanger }: { held: Held; language: string; online: boolean; words: (l: { kind: string; data: unknown }) => string; onDanger: (sign: string) => void }) {
  const [step, setStep] = useState<Step>("start"), [shown, setShown] = useState<Shown>(NONE), [seconds, setSeconds] = useState(0), [level, setLevel] = useState(0), [text, setText] = useState(""), [spoken, setSpoken] = useState(false);
  const [cards, setCards] = useState<Card[]>([]), [doubts, setDoubts] = useState<Doubt[]>([]), [plans, setPlans] = useState<string[]>([]), [unread, setUnread] = useState<string[]>([]);
  const now = useRef({ held, language, onDanger, words }), mic = useRef<Recorder | null>(null), pieces = useRef<Pieces | null>(null), stop = useRef<AbortController | null>(null), ids = useRef(0);
  useEffect(() => { now.current = { held, language, onDanger, words }; });
  const clear = () => { mic.current?.close(); mic.current = null; pieces.current?.close(); pieces.current = null; stop.current?.abort(); stop.current = null; };
  useEffect(() => clear, []);

  const who = () => { const { held, language } = now.current; return { language: orEnglish(language), medicines: held.profile.medicines, lowers_sugar: forLesson(held).lowersSugar }; };
  /** Danger ends everything here, on whichever piece or word it was found, and nothing that was told is kept. */
  const danger = (sign: string) => { clear(); setShown(NONE); setText(""); setCards([]); setDoubts([]); setStep("start"); now.current.onDanger(sign); };
  const ask = (words: string, day?: string) => {
    const { held } = now.current, at = new Date();
    return readTold({ ...who(), words, now: at.toISOString(), zone: held.zone, ...(day && { day }), usual: usualOf(held.entries, dayOf(at, held.zone)), meals: held.profile.setup.meal_times ?? null }, (stop.current ??= new AbortController()).signal);
  };
  const cardOf = (d: ToldDay): Card => ({ ...d, id: ++ids.current, lines: d.lines.map((line) => ({ line, off: false })), kept: null, busy: false, failed: false });
  const some = (d: ToldDay) => d.lines.length > 0 || Boolean(d.ask) || d.left.length > 0;

  const read = async (words: string) => {
    setText(words);
    // Our own danger words are on this device, so they work without a signal too.
    const sorted = sort(words, orEnglish(now.current.language)); if (sorted.is === "danger") return danger(sorted.sign);
    setStep("reading"); const mine = (stop.current ??= new AbortController()), r = await ask(words); if (mine.signal.aborted) return;
    if (r.is === "danger") return danger(r.sign);
    if (r.is !== "days") return setStep(r.is === "held" ? (words.length > LONG ? "long" : "lost") : r.is);
    const days = r.days.filter(some); setUnread(r.unread); if (!days.length && !r.unclear.length) { setPlans(r.left); return setStep("unread"); }
    setCards(days.map(cardOf)); setDoubts(r.unclear.map((u) => ({ ...u, id: ++ids.current, busy: false, failed: false }))); setPlans(r.left); setStep("days");
  };
  /** Once nothing is on its way any more: read it, or say what is missing. */
  const settle = async () => {
    const p = pieces.current; if (!p) return;
    setStep("reading"); await p.done(); if (pieces.current !== p) return;
    const s = p.shown; if (s.stopped?.is === "danger") return;
    if (s.stopped) return setStep("resting");
    if (s.failed) return setStep(!navigator.onLine ? "offline" : s.words ? "some" : "lost");
    if (!s.words) return setStep("nothing");
    await read(s.words);
  };
  const talk = async () => {
    clear(); setShown(NONE); setSeconds(0); setLevel(0); setSpoken(true); setCards([]); setDoubts([]);
    if (!navigator.onLine) return setStep("offline");
    setStep("waiting"); const mine = (stop.current = new AbortController());
    const p = (pieces.current = new Pieces((sound, before) => hearPiece(sound, { ...who(), before }, mine.signal), () => {
      setShown(p.shown); const { stopped } = p.shown;
      // The first danger ends the recording, however much is still to be said.
      if (stopped?.is === "danger") danger(stopped.sign); else if (stopped) { mic.current?.close(); mic.current = null; setStep("resting"); }
    }));
    const { record } = await import("@/device/catchup-mic"), m = await record({ piece: (s) => p.add(s), level: setLevel, seconds: setSeconds, ended: () => { mic.current = null; void settle(); } });
    if (mine.signal.aborted) { if (typeof m !== "string") m.close(); return; }
    if (typeof m === "string") return setStep(m);
    mic.current = m; setStep("talk");
  };
  const done = () => { mic.current?.stop(); mic.current = null; void settle(); };
  // The signal went away in the middle: the pieces already made stay here, and can be sent again.
  useEffect(() => { if (!online && mic.current) { mic.current.stop(); mic.current = null; void settle(); } }, [online]); // eslint-disable-line react-hooks/exhaustive-deps

  const card = (id: number, change: Partial<Card> | ((c: Card) => Partial<Card>)) => setCards((all) => all.map((c) => (c.id === id ? { ...c, ...(typeof change === "function" ? change(c) : change) } : c)));
  return {
    step, shown, seconds, level, text, spoken, cards, doubts, plans, unread, setText, talk, done,
    type: () => { clear(); setSpoken(false); setStep("type"); },
    send: () => { const t = text.trim(); if (t) void read(t); },
    again: () => { if (pieces.current?.shown.failed) { pieces.current.again(); void settle(); } else if (text.trim()) void read(text.trim()); else void talk(); },
    without: () => { const w = pieces.current?.shown.words; if (w) void read(w); },
    restart: () => { clear(); setShown(NONE); setText(""); setCards([]); setDoubts([]); setPlans([]); setUnread([]); setStep("start"); }, close: clear,
    take: (id: number, n: number) => card(id, (c) => ({ lines: c.lines.map((l, k) => (k === n ? { ...l, off: !l.off } : l)) })),
    answer: (id: number, lines: LogLine[]) => card(id, (c) => ({ ask: null, lines: [...c.lines, ...lines.map((line) => ({ line, off: false }))] })),
    async yes(c: Card) {
      card(c.id, { busy: true, failed: false });
      try {
        const k = await keepLines(c.lines.filter((l) => !l.off).map((l) => l.line), spoken ? "voice" : "tap", now.current.words), store = await openTaal();
        // They were on the page when the person said yes, so nothing is left to confirm.
        for (const id of k.check) await store.fix(id, {});
        card(c.id, { kept: k.ids, busy: false });
      } catch { card(c.id, { busy: false, failed: true }); }
    },
    async back(c: Card) { card(c.id, { busy: true }); try { const store = await openTaal(); for (const id of c.kept ?? []) await store.remove(id); card(c.id, { kept: null, busy: false, failed: false }); } catch { card(c.id, { busy: false, failed: true }); } },
    leave: (id: number) => setDoubts((all) => all.filter((d) => d.id !== id)),
    async on(d: Doubt, day: string) {
      const mark = (change: Partial<Doubt>) => setDoubts((all) => all.map((x) => (x.id === d.id ? { ...x, ...change } : x))); mark({ busy: true, failed: false });
      const mine = (stop.current ??= new AbortController()), r = await ask(d.words, day); if (mine.signal.aborted) return;
      if (r.is === "danger") return danger(r.sign);
      if (r.is !== "days") return mark({ busy: false, failed: true });
      const told = r.days[0]; setDoubts((all) => all.filter((x) => x.id !== d.id));
      if (told) setCards((all) => [...all, some(told) ? cardOf(told) : { ...cardOf(told), left: [d.words] }].sort((a, b) => a.day.localeCompare(b.day)));
    },
  };
}
