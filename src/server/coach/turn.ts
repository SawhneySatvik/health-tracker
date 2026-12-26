import "server-only";
import type { BodyMoment } from "@taal/body";
import { check, type Card, type Language, type Order } from "@taal/cards";
import { fixed, help, sort, type Sign } from "@taal/rules";
import { whyResting } from "@taal/sarvam-router";
import type { TurnEvent } from "@/turn.ts";
import { isEcho, isOwnLine } from "@/voice/echo.ts";
import { ladder, showFor, wordsFor } from "./ladder.ts";
import { Sentences } from "./sentences.ts";

/** Both times are in milliseconds since 1970. The first piece has to be there by `firstBy`. */
export interface Until { signal: AbortSignal; deadline: number; firstBy?: number }
export type Piece = { order: unknown } | { text: string };
/** What a turn needs from the outside. The real one is Sarvam; tests use their own. */
export interface Voices {
  hear(sound: { bytes: Uint8Array; mime: string }, language: Language, u: Until): Promise<{ words: string; language: Language | null; credits: number }>;
  /** Throws when it can't tell. A guess is not an answer. */
  danger(words: string, u: Until): Promise<{ sign: Sign | null; credits: number }>;
  /** `wrong` is set on a second try: what was asked for, and what is allowed instead. */
  answer(words: string, u: Until, wrong?: { order: unknown; allowed: string[] }): AsyncIterable<Piece | { credits: number }>;
  speak(words: string, language: Language, u: Until): AsyncIterable<{ mime: string; bytes: Uint8Array } | { credits: number }>;
}
export interface Turn {
  said: { words: string } | { sound: { bytes: Uint8Array; mime: string } };
  language: Language; card: Card; now: BodyMoment | null; tried: string[]; lowersSugar: boolean;
  /** What the coach was saying when the person began, to tell its echo from them. */
  saying?: string;
  /** False when the person keeps the coach's voice off. */
  aloud: boolean;
  mayChange: (id: string) => boolean;
  /** The person has gone, or has begun to speak again. */
  gone?: AbortSignal;
}
/** From the last word to the first sound. After that the coach admits it lost the thread. */
export const FIRST_SOUND = 4_000;
/** What is kept back for turning the words into sound. */
const FOR_VOICE = 1_100;
/** Once the coach is talking it may finish, up to here. */
const LONGEST = 12_000;

/** A line of events that several workers fill and one reader empties. */
class Line {
  private waiting: TurnEvent[] = []; private wake?: () => void; private done = false;
  push(e: TurnEvent) { this.waiting.push(e); this.wake?.(); }
  close() { this.done = true; this.wake?.(); }
  async *read(): AsyncGenerator<TurnEvent> {
    for (;;) {
      while (this.waiting.length) yield this.waiting.shift()!;
      if (this.done) return;
      await new Promise<void>((r) => (this.wake = r));
    }
  }
}
const by = <T>(p: Promise<T>, at: number, now: () => number): Promise<T> => {
  let t: ReturnType<typeof setTimeout>;
  return Promise.race([p, new Promise<never>((_, no) => { t = setTimeout(() => no(new Error("too late")), Math.max(0, at - now())); })]).finally(() => clearTimeout(t));
};
const base64 = (b: Uint8Array) => Buffer.from(b).toString("base64");

/** One turn. Danger first, always. Nothing is shown, moved or said until the danger check has passed. */
export async function* turn(t: Turn, v: Voices, now = Date.now): AsyncGenerator<TurnEvent> {
  const start = now(), deadline = start + FIRST_SOUND, stop = new AbortController();
  const u: Until = { signal: t.gone ? AbortSignal.any([stop.signal, t.gone]) : stop.signal, deadline };
  let credits = 0, heardAt = 0, soundAt = 0, language = t.language, said = "";
  const end = (): TurnEvent => ({ is: "end", ms: { heard: heardAt, first_sound: soundAt, all: now() - start }, credits: Math.round(credits * 1e4) / 1e4 });
  const inDanger = (sign: Sign): TurnEvent => { const h = help(sign, language, t.lowersSugar, said); return { is: "danger", sign: h.sign, words: h.words, call: h.call }; };
  try {
    let words = "words" in t.said ? t.said.words : "";
    if ("sound" in t.said) {
      try { const h = await by(v.hear(t.said.sound, t.language, u), deadline, now); words = h.words; credits += h.credits; language = h.language ?? language; }
      catch (e) { yield resting(e) ?? { is: "lost", why: "down", words: fixed("lost", language) }; yield end(); return; }
    }
    words = said = words.trim(); heardAt = now() - start;
    if (!words) { yield { is: "lost", why: "unclear", words: fixed("unclear", language) }; yield end(); return; }

    // Danger comes first. Only a long, exact piece of the coach's own line may be taken for its echo.
    const sorted = sort(words, language);
    if (t.saying && (sorted.is === "danger" ? isOwnLine : isEcho)(words, t.saying)) {
      // Someone may answer in the coach's own words: "a sharp pain". So even an echo is checked, unless it is a long exact piece of the coach's line.
      // The coach speaks of sharp pain too often to stop a lesson for its echo. The word list has heard "a sharp pain" by now.
      if (!isOwnLine(words, t.saying)) { const d = await by(v.danger(words, u), deadline, now).catch(() => null); if (d) { credits += d.credits; if (d.sign && d.sign !== "sharp_pain") yield inDanger(d.sign); } }
      yield end(); return;
    }
    yield { is: "heard", words, language };
    if (sorted.is === "danger") { yield inDanger(sorted.sign); yield end(); return; }
    if (sorted.is === "command") { yield { is: "command", command: sorted.command }; yield end(); return; }
    yield { is: "hold" };

    const line = new Line();
    const work = reply(words).catch(() => undefined).finally(() => line.close());
    try {
      const d = await by(v.danger(words, u), deadline, now); credits += d.credits;
      if (d.sign) { stop.abort(); yield inDanger(d.sign); yield end(); return; }
    } catch (e) { stop.abort(); yield resting(e) ?? { is: "lost", why: "down", words: fixed("only_buttons", language) }; yield end(); return; }
    for await (const e of line.read()) { if (e.is === "sound" && !soundAt) soundAt = now() - start; yield e; }
    await work;
    yield end();

    /** Thinks and speaks into `line`. Runs beside the danger check, which decides whether anyone hears it. */
    async function reply(words: string) {
      const sentences: string[] = []; let n = 0, voices = Promise.resolve();
      const say = (s: string) => {
        const k = n++; sentences.push(s);
        // Each sentence goes to the voice at once. They are handed over in order.
        const sound = t.aloud ? collect(v.speak(s, language, { signal: u.signal, deadline: start + LONGEST, firstBy: k ? undefined : deadline })) : null;
        voices = voices.then(async () => { line.push({ is: "say", n: k, words: s }); if (sound) for await (const s of sound) line.push({ is: "sound", n: k, ...s }); }).catch(() => undefined);
      };
      const act = (order: Order) => { if (order.do === "stop_for_safety") line.push(inDanger(SIGNS_OF[order.sign] ?? "sharp_pain")); else line.push({ is: "do", order }); };
      const ok = await think(words, act, say);
      if (!ok) {
        // No model could help. "My wrist hurts" must not be met with the next line about the movement.
        const hurts = HURTS.test(words) ? t.card.asks.find((a) => a.id === "it_hurts") : undefined;
        const s = hurts ? { order: hurts.show, words: hurts.say } : ladder(t.card, t.now, t.tried, t.mayChange); act(s.order); say(s.words);
      }
      await voices;
    }

    /** True when something was said. The body moves once at most: a second order would undo the first. */
    async function think(words: string, act: (o: Order) => void, say: (s: string) => void): Promise<boolean> {
      const own = new AbortController(), firstBy = deadline - FOR_VOICE, late = setTimeout(() => own.abort(), Math.max(0, firstBy - now()));
      const until = { signal: AbortSignal.any([u.signal, own.signal]), deadline: start + LONGEST, firstBy };
      let wrong: { order: unknown; allowed: string[] } | undefined, spoke = 0, done: Order | undefined;
      const speak = (all: string[]) => { for (const s of all) { clearTimeout(late); say(s); spoke++; } };
      try {
        for (let tries = 0; tries < 2; tries++) {
          const cut = new Sentences(); let again = false;
          for await (const p of v.answer(words, until, wrong)) {
            if ("credits" in p) { credits += p.credits; continue; }
            if ("text" in p) {
              // The words of a card line with no order: the body still shows it.
              const own = !done && !spoke ? showFor(p.text, t.card) : null;
              if (own && !(own.do === "change" && !t.mayChange(own.to))) act((done = own));
              speak(cut.add(p.text)); continue;
            }
            if (done) continue;
            const c = check(p.order, t.card), barred = c.ok && c.order.do === "change" && !t.mayChange(c.order.to);
            if (c.ok && !barred) { done = c.order; act(done); if (done.do === "stop_for_safety") return true; continue; }
            wrong = { order: p.order, allowed: c.ok ? [...t.card.easier, ...t.card.harder, ...t.card.swap].map((x) => x.to).filter(t.mayChange) : c.allowed };
            // Words already on their way can't be taken back, so then there is no second try.
            again = !spoke; break;
          }
          if (again) continue;
          speak(cut.end());
          break;
        }
      } catch { /* whatever was said and done so far stands */ } finally { clearTimeout(late); }
      if (!spoke && done) { const s = wordsFor(done, t.card); if (s) say(s); return true; }
      return spoke > 0;
    }

    async function* collect(it: AsyncIterable<{ mime: string; bytes: Uint8Array } | { credits: number }>) {
      // Started now, read later: the first sentence is being spoken while the next is made.
      const got: { mime: string; base64: string }[] = []; let done = false, wake: (() => void) | undefined;
      const pump = (async () => { try { for await (const p of it) { if ("credits" in p) credits += p.credits; else { got.push({ mime: p.mime, base64: base64(p.bytes) }); wake?.(); } } } catch { /* the words are on the screen */ } finally { done = true; wake?.(); } })();
      for (;;) { while (got.length) yield got.shift()!; if (done) break; await new Promise<void>((r) => (wake = r)); }
      await pump;
    }
  } finally { stop.abort(); }
}

const HURTS = /\b(pain|paining|painful|hurt|hurts|hurting|ache|aches|aching|sore)\b|\b(dard|dukh|dukhta|dukhti|dukhra|vali|valikuthu|valikkuthu|noppi|byatha|betha|dukhat|dukhtu|novu|vedana|peed)\b|दर्द|दुख|चुभ|वेदना|வலி|నొప్పి|ব্যথা|ব্যাথা|દુખ|દર્દ|ನೋವು|വേദന|ਦਰਦ|ਪੀੜ|ਦੁਖ|ଯନ୍ତ୍ରଣା|ବ୍ୟଥା|ଦରଜ|ବିନ୍ଧ/i;
const SIGNS_OF: Record<string, Sign> = { emergency: "emergency", dizzy: "dizzy", low_sugar: "low_sugar", sharp_pain: "sharp_pain", despair: "despair" };
/** A limit was reached. Not a fault, and it says so. */
function resting(e: unknown): TurnEvent | null { const why = whyResting(e); return why ? { is: "resting", why } : null; }
