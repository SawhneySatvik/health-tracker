import "server-only";
import { fixed, help, sort, type Sign } from "@taal/rules";
import type { HomeEvent } from "@/home-turn.ts";
import type { SetupAsk } from "@/setup-turn.ts";
import { isOwnLine } from "@/voice/echo.ts";
import type { Until, Voices } from "../coach/turn.ts";
import { resting } from "../home/turn.ts";
import { answerOf, fillOf, plainly, setupTalk, type Form } from "./brain.ts";

export interface SetupVoices extends Pick<Voices, "hear" | "danger" | "speak"> { answer(t: ReturnType<typeof setupTalk>, u: Until): Promise<{ form: Form; credits: number }> }
export interface SetupTurn { ask: SetupAsk; said: { words: string } | { sound: { bytes: Uint8Array; mime: string } }; gone?: AbortSignal }
const HEAR_BY = 6_000, CHECK_BY = 5_000, ANSWER_BY = 7_000, SPEAK_BY = 12_000;

/** One spoken or typed answer to a setup question. Danger first, as everywhere: "chest pain" gets help before it gets written down. */
export async function* setupTurn(t: SetupTurn, v: SetupVoices, now = Date.now): AsyncGenerator<HomeEvent> {
  const { ask } = t, start = now(), stop = new AbortController(), signal = t.gone ? AbortSignal.any([stop.signal, t.gone]) : stop.signal, until = (ms: number): Until => ({ signal, deadline: now() + ms });
  let credits = 0, heardAt = 0, soundAt = 0, language = ask.language, words = "";
  const end = (): HomeEvent => ({ is: "end", ms: { heard: heardAt, first_sound: soundAt, all: now() - start }, credits: Math.round(credits * 1e4) / 1e4 });
  const inDanger = (sign: Sign): HomeEvent => { const h = help(sign, language, ask.lowers_sugar, words); return { is: "danger", sign: h.sign, words: h.words, call: h.call }; };
  const lost = (key: "unclear" | "lost" | "only_buttons", why: "unclear" | "down"): HomeEvent => ({ is: "lost", why, words: fixed(key, language), keep: false });
  try {
    if ("words" in t.said) words = t.said.words.trim();
    else try { const h = await v.hear(t.said.sound, language, until(HEAR_BY)); words = h.words.trim(); credits += h.credits; language = h.language ?? language; } catch (e) { yield resting(e) ?? lost("lost", "down"); yield end(); return; }
    heardAt = now() - start;
    if (!words) { yield lost("unclear", "unclear"); yield end(); return; }
    // The coach reads out a list of illnesses. Only a long exact piece of it is an echo: "diabetes" alone is an answer.
    if (ask.saying && isOwnLine(words, ask.saying)) { yield end(); return; }
    yield { is: "heard", words, language };
    const sorted = sort(words, language);
    if (sorted.is === "danger") { yield inDanger(sorted.sign); yield end(); return; }
    if (sorted.is === "command") {
      if (["stop", "wait", "louder", "quieter"].includes(sorted.command)) { yield { is: "command", command: sorted.command }; yield end(); return; }
      if (sorted.command === "skip" || sorted.command === "next") { yield { is: "fill", fill: { skip: true } }; yield end(); return; }
    }
    const plain = plainly(ask.asking, words, language); if (plain) { yield { is: "fill", fill: plain }; yield end(); return; }
    const checking = v.danger(words, until(CHECK_BY)), thinking = v.answer(setupTalk({ ...ask, language }, words), until(ANSWER_BY)).catch(() => null);
    checking.catch(() => {});
    let sign: Sign | null;
    try { const d = await checking; credits += d.credits; sign = d.sign; } catch (e) { yield resting(e) ?? lost("only_buttons", "down"); yield end(); return; }
    if (sign) { stop.abort(); yield inDanger(sign); yield end(); return; }

    const answer = await thinking; if (!answer) { yield lost("lost", "down"); yield end(); return; }
    credits += answer.credits;
    const fill = fillOf(answer.form, { ...ask, language }, words), say = answerOf(answer.form, words, language);
    if (Object.keys(fill).length) yield { is: "fill", fill };
    else if (say) {
      yield { is: "say", words: say };
      try { for await (const p of v.speak(say, language, until(SPEAK_BY))) { if ("credits" in p) credits += p.credits; else { soundAt ||= now() - start; yield { is: "sound", mime: p.mime, base64: Buffer.from(p.bytes).toString("base64") }; } } } catch { /* the words are on the screen */ }
    } else yield lost("unclear", "unclear");
    yield end();
  } finally { stop.abort(); }
}
