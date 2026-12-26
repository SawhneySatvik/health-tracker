import "server-only";
import { fixed, help, lowersSugar, sort, type Sign } from "@taal/rules";
import { whyResting } from "@taal/sarvam-router";
import type { Card } from "@taal/cards";
import { atHome, type HomeAsk, type HomeEvent, type LogLine } from "@/home-turn.ts";
import { isEcho, isOwnLine } from "@/voice/echo.ts";
import type { Until, Voices } from "../coach/turn.ts";
import type { Read } from "../log/read.ts";
import { keepOf, safeWords, said, talk, wishOf, type Form, type Wish } from "./brain.ts";

/** What a turn needs from the outside. Tests bring their own. */
export interface HomeVoices extends Pick<Voices, "hear" | "danger" | "speak"> {
  answer(t: ReturnType<typeof talk>, u: Until): Promise<{ form: Form; credits: number }>;
  /** Reads the day out of the words. It is given the danger check that is already being made. */
  read(words: string, danger: () => Promise<Sign | null>, language: HomeAsk["language"]): Promise<Read>;
}
export interface HomeTurn { ask: HomeAsk; said: { words: string } | { sound: { bytes: Uint8Array; mime: string } }; cards: readonly Card[]; /** The day it is for them. It turns over at 4 am. */ today: string; gone?: AbortSignal }
/** Nothing is moving here, so a little more patience than in the middle of a set. */
export const ANSWER_BY = 7_000;
const HEAR_BY = 6_000, CHECK_BY = 5_000, SPEAK_BY = 12_000;
/** These wait for a yes before they count: nobody's tablet or sugar may rest on a half-heard word. */
export const CHECKED = ["dose", "pressure", "sugar", "weight"];

/** One turn outside a workout. Danger first, always: until that check has passed nothing is written, changed or said. */
export async function* homeTurn(t: HomeTurn, v: HomeVoices, now = Date.now): AsyncGenerator<HomeEvent> {
  const { ask } = t, start = now(), stop = new AbortController(), signal = t.gone ? AbortSignal.any([stop.signal, t.gone]) : stop.signal;
  let credits = 0, heardAt = 0, soundAt = 0, language = ask.language, said_ = "";
  const end = (): HomeEvent => ({ is: "end", ms: { heard: heardAt, first_sound: soundAt, all: now() - start }, credits: Math.round(credits * 1e4) / 1e4 });
  const inDanger = (sign: Sign): HomeEvent => { const h = help(sign, language, ask.lowers_sugar || lowersSugar(ask.medicines), said_); return { is: "danger", sign: h.sign, words: h.words, call: h.call }; };
  const until = (ms: number): Until => ({ signal, deadline: now() + ms });
  try {
    let words = "words" in t.said ? t.said.words : "";
    if ("sound" in t.said) {
      try { const h = await v.hear(t.said.sound, language, until(HEAR_BY)); words = h.words; credits += h.credits; language = h.language ?? language; }
      catch (e) { yield resting(e) ?? { is: "lost", why: "down", words: fixed("lost", language), keep: false }; yield end(); return; }
    }
    words = said_ = words.trim(); heardAt = now() - start;
    if (!words) { yield { is: "lost", why: "unclear", words: fixed("unclear", language), keep: false }; yield end(); return; }
    const sorted = sort(words, language);
    if (ask.saying && (sorted.is === "danger" ? isOwnLine : isEcho)(words, ask.saying)) {
      // Someone may answer in the coach's own words: "yes, nothing matters". So even an echo is checked, unless it is a long exact piece of the coach's line.
      if (!isOwnLine(words, ask.saying)) { const d = await v.danger(words, until(CHECK_BY)).catch(() => null); if (d) { credits += d.credits; if (d.sign) yield inDanger(d.sign); } }
      yield end(); return;
    }
    yield { is: "heard", words, language };
    if (sorted.is === "danger") { yield inDanger(sorted.sign); yield end(); return; }
    const does = sorted.is === "command" ? atHome(sorted.command, ask.realm) : null;
    if (sorted.is === "command" && does) { yield does === "start" ? { is: "open", place: "workout" } : { is: "command", command: sorted.command }; yield end(); return; }

    const mind = ask.realm === "mind";
    const checking = v.danger(words, until(CHECK_BY)).then((d) => { credits += d.credits; return d.sign; });
    const thinking = ask.only_log ? Promise.resolve(null) : v.answer(talk({ ...ask, language }, words, t.cards, t.today), until(ANSWER_BY)).then((a) => { credits += a.credits; return a; }).catch(() => null);
    // Mind keeps nothing, so nothing said there is ever read for the log.
    const reading: Promise<Read> = mind ? Promise.resolve({ lines: [] }) : v.read(words, () => checking, language).catch((): Read => ({ unread: true, checked: false }));
    let sign: Sign | null;
    try { sign = await checking; } catch (e) { yield resting(e) ?? { is: "lost", why: "down", words: fixed("only_buttons", language), keep: !mind }; yield end(); return; }
    if (sign) { stop.abort(); yield inDanger(sign); yield end(); return; }

    const answer = await thinking, wish: Wish | null = answer && wishOf(answer.form, ask, t.cards, t.today);
    const own = answer ? safeWords(answer.form.say, [words, JSON.stringify(ask.about), ...ask.said.map((s) => s.words)].join(" "), language) : "";
    let spoke = false;
    async function* say(text: string): AsyncGenerator<HomeEvent> {
      if (!text) return;
      spoke = true; yield { is: "say", words: text };
      if (!ask.aloud) return;
      try { for await (const p of v.speak(text, language, until(SPEAK_BY))) { if ("credits" in p) credits += p.credits; else { soundAt ||= now() - start; yield { is: "sound", mime: p.mime, base64: Buffer.from(p.bytes).toString("base64") }; } } } catch { /* the words are on the screen */ }
    }
    // An answer or a change doesn't wait for the log.
    if (wish?.is === "plan") yield { is: "plan", wish: wish.wish };
    if (wish?.is === "open") yield { is: "open", place: wish.place, ...(wish.move && { move: wish.move }) };
    if (wish?.is === "mood") yield { is: "mood", mood: wish.mood };
    // What was done is said by us, so that nothing is promised that did not happen. The device leaves it out when the rules refuse.
    if (wish?.is === "plan") yield* say(said("changed", language)); else if (wish && wish.is !== "log" && (wish.is !== "open" || mind)) yield* say(own);

    const keep = answer && keepOf(answer.form, ask, words);
    const read = await reading;
    if ("danger" in read) { yield { is: "danger", sign: read.danger.sign, words: read.danger.words, call: read.danger.call }; yield end(); return; }
    // An ache of today is in the log already. It isn't something to know next month.
    if (keep && !((keep.kind === "injury" || keep.kind === "condition") && "lines" in read && read.lines.some((l) => l.kind === "pain"))) yield keep;
    if ("unread" in read) { if (!wish || wish.is === "log" || ask.only_log) yield { is: "lost", why: "down", words: fixed("lost", language), keep: true }; yield end(); return; }
    const lines = read.lines.map((l): LogLine => ({ ...l, data: { ...l.data }, sure: CHECKED.includes(l.kind) ? "guess" : l.sure }));
    const choices = read.ask?.choices?.map((c) => ({ words: c.words, lines: c.lines.map((l): LogLine => ({ ...l, data: { ...l.data } })) })) ?? [];
    if (lines.length || read.ask) {
      yield { is: "lines", lines, ask: read.ask ? { words: read.ask.words, choices } : null };
      if (!spoke) yield* say(read.ask?.words ?? said(lines.some((l) => l.sure === "guess") ? "check" : "noted", language));
    } else if (!spoke && !keep && !["plan", "open", "mood"].includes(wish?.is ?? "")) yield { is: "lost", why: "unclear", words: fixed(answer || ask.only_log ? "unclear" : "lost", language), keep: false };
    yield end();
  } finally { stop.abort(); }
}
export function resting(e: unknown): HomeEvent | null { const why = whyResting(e); return why ? { is: "resting", why } : null; }
