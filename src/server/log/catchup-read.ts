import "server-only";
import { help, lowersSugar, sort, type Sign } from "@taal/rules";
import { whyResting, type Caller } from "@taal/sarvam-router";
import { addDays, dayOf } from "@taal/store";
import type { z } from "zod";
import { BACK, type HearAsk, type HearBack, type ReadAsk, type ReadBack, type ToldDay } from "@/catchup-turn.ts";
import type { LogLine } from "@/home-turn.ts";
import { CHECKED } from "@/server/home/turn.ts";
import { router } from "@/server/router.ts";
import { cutDays, forDay, type Piece, type Told } from "./catchup.ts";
import { readLog, sarvam, type Outside, type Until } from "./read.ts";
import { known } from "./mark.ts";
import { parts } from "./parts.ts";
import { local, moment } from "./times.ts";
import { tokens } from "./words.ts";

export interface Sound { bytes: Uint8Array; mime: string; seconds: number }
type Who = Pick<z.infer<typeof ReadAsk>, "language" | "medicines" | "lowers_sugar">;
export interface Ears {
  /** `heard` is what was said, word for word. `text` is the same, tidied up. */
  hear(s: Sound, words: string[], u: Until): Promise<{ heard: string; text: string }>; /** Throws when it can't tell. */ danger: Outside["danger"];
}
export type Eyes = Outside;
export const sarvamEars = (caller: Caller): Ears => ({
  danger: sarvam(caller).danger,
  // The language is left to Sarvam, because people mix. The names of their medicines are the words it can't guess.
  async hear(s, names, u) { const { value } = await router().catchUp(s, caller, { ...u, ...(names.length && { vocabulary: names.map((word) => ({ word })) }) }); return { heard: value.heard, text: value.text || value.heard }; },
});

/** A long story asks for more checks at once than a minute has places for, so here they may wait longer than on the home page. Nothing is shown before they have all passed. */
const HEAR_BY = 20_000, CHECK_BY = 10_000, AT_ONCE = 4, MOST_AGAIN = 6;
const signOf = (sign: Sign, w: Who, words: string): Sign => help(sign, w.language, w.lowers_sugar || lowersSugar(w.medicines), words).sign;
/** The same two checks as on the home page: our word lists, then the model. Throws when the model can't tell. `once` is looked at as a whole besides, and gets no second call, because the others hold every word of it. */
async function danger(all: string[], w: Who, check: Outside["danger"], signal: AbortSignal, once?: string): Promise<Sign | null> {
  for (const words of all) { const s = sort(words, w.language); if (s.is === "danger") return signOf(s.sign, w, words); }
  const found = await Promise.all(all.map((words) => check(words, { signal, deadline: Date.now() + CHECK_BY, both: words !== once }))), k = found.findIndex(Boolean);
  return k < 0 ? null : signOf(found[k]!, w, all[k]);
}
/** Runs with a stop button that is pressed at the end, whatever happens, or when the person leaves. */
async function stoppable<T>(signal: AbortSignal | undefined, run: (s: AbortSignal) => Promise<T>): Promise<T> {
  const stop = new AbortController(), off = () => stop.abort(); signal?.addEventListener("abort", off, { once: true });
  try { return await run(stop.signal); } finally { signal?.removeEventListener("abort", off); stop.abort(); }
}

/** Writes one piece down. Its words are given back only once both checks have passed, so danger in the first piece never waits for the last. */
export const hear = (sound: Sound, ask: z.infer<typeof HearAsk>, caller: Caller, signal?: AbortSignal, ears: Ears = sarvamEars(caller)): Promise<HearBack> => stoppable(signal, async (signal) => {
  let got; try { got = await ears.hear(sound, ask.medicines.map((m) => m.name.slice(0, 60)), { signal, deadline: Date.now() + HEAR_BY }); } catch (e) { if (whyResting(e)) return { is: "resting" }; throw e; }
  const said = [...new Set([got.heard.trim(), got.text.trim()])].filter(Boolean); if (!said.length) return { is: "heard", words: "" };
  try { const sign = await danger(said.map((s) => `${ask.before} ${s}`.trim()), ask, ears.danger, signal); return sign ? { is: "danger", sign } : { is: "heard", words: got.text.trim() }; }
  catch (e) { return { is: whyResting(e) ? "resting" : "held" }; }
});

/** Two minutes of words in one question would hide one bad sentence among forty good ones. */
const WINDOW = 500;
export function windows(words: string): string[] {
  const all = (words.match(/[^.!?।\n]+[.!?।\n]*/g) ?? [words]).flatMap((s) => s.trim().match(/[\s\S]{1,300}(?=\s|$)|[\s\S]{1,300}/g) ?? []).map((s) => s.trim()).filter(Boolean), out: string[] = [];
  let now: string[] = [];
  for (const s of all) { if (now.length && [...now, s].join(" ").length > WINDOW) { out.push(now.join(" ")); now = now.slice(-1); } now.push(s); }
  return [...out, now.join(" ")];
}

type Asked = Omit<z.infer<typeof ReadAsk>, "now"> & { now: Date };
/** What was told, day by day, as drafts. Danger first: until the checks have passed for all of it, nothing is given back. */
export const readDays = (ask: Asked, caller: Caller, signal?: AbortSignal, eyes: Eyes = sarvam(caller)): Promise<ReadBack> => stoppable(signal, async (signal) => {
  const today = dayOf(ask.now, ask.zone), { day } = ask;
  // The second call for danger is asked about the windows, which together hold every word, and not again for the whole or for each day. Else a long story takes more places than a minute has.
  const parts = windows(ask.words), whole = parts.length > 1 ? ask.words : undefined, checking = danger([...(whole ? [whole] : []), ...parts], ask, eyes.danger, signal, whole);
  const cut = !day ? cutDays(ask.words, ask) : day <= today && day >= addDays(today, -BACK) ? { days: [forDay(ask.words, day, ask)], unclear: [], left: [] } : { days: [], unclear: [{ why: "too_old" as const, words: ask.words, maybe: [] }], left: [] };
  // Read beside the check, to save time. Nobody sees any of it before the check has passed. What has no day yet is read as if it were today, only to see whether there is anything in it to ask about.
  const doubts = cut.unclear.filter((u) => u.maybe?.length !== 0), jobs = [...cut.days, ...doubts.map((u) => forDay(u.words, today, ask))], queue = [...jobs.keys()], done: Day[] = [];
  const reading = Promise.all(Array.from({ length: AT_ONCE }, async () => { for (let k = queue.shift(); k !== undefined && !signal.aborted; k = queue.shift()) done[k] = await one(jobs[k], ask, caller, eyes, k < cut.days.length); }));
  let sign; try { sign = await checking; } catch (e) { void reading.catch(() => {}); return { is: whyResting(e) ? "resting" : "held" }; }
  if (sign) { void reading.catch(() => {}); return { is: "danger", sign }; }
  await reading;
  for (const d of done) if (typeof d === "object" && "danger" in d) return { is: "danger", sign: signOf(d.danger, ask, ask.words) };
  if (done.includes("held")) return { is: "held" }; if (done.includes("resting")) return { is: "resting" };
  if (done.length && done.every((d) => d === "failed")) throw new Error("Nothing could be read.");
  // One day that couldn't be read doesn't hold up the others. Its words are shown as not written down.
  const days = cut.days.map((c, k): ToldDay => { const d = done[k]; return typeof d === "object" && "day" in d ? d : { day: c.day, lines: [], ask: null, left: c.pieces.map((p) => p.told) }; });
  const empty = new Set(doubts.filter((_, k) => { const d = done[cut.days.length + k]; return typeof d === "object" && "day" in d && !d.lines.length && !d.ask; }));
  return { is: "days", days, unclear: cut.unclear.filter((u) => !empty.has(u)), left: cut.left, unread: [...empty].map((u) => u.words) };
});

type Day = ToldDay | { danger: Sign } | "held" | "resting" | "failed";
/** One day. A sentence that nothing came of is read once more by itself, because the model now and then answers a whole day with nothing. If nothing comes then either, it is shown as not written down, so that nothing told is lost in silence. */
async function one(told: Told, a: Asked, caller: Caller, eyes: Eyes, again: boolean): Promise<Day> {
  const all = await read(told, a, caller, eyes); if (typeof all === "string" || "danger" in all || !again) return all;
  const flat = (s: string) => tokens(s).map((t) => t.word).join(" "), from = [...all.lines.map((l) => l.piece), ...(all.ask ? [all.ask.piece] : []), ...all.left].map(flat).filter(Boolean);
  const something = ({ words }: Piece) => { const p = parts(tokens(words), a.language); return known(words, a.language, a.medicines).length > 0 && !p.every((x) => x.no || x.will || x.other || x.asks); };
  const missed = told.pieces.filter((p) => !from.some((f) => ` ${flat(p.words)} `.includes(` ${f} `)) && something(p)).slice(0, MOST_AGAIN);
  // Alone in its day, it has just been read twice.
  const more = told.pieces.length < 2 ? missed.map(() => null) : await Promise.all(missed.map((p) => read({ ...told, words: p.words, pieces: [p] }, a, caller, eyes)));
  for (const [k, m] of more.entries()) {
    if (m && typeof m === "object" && "danger" in m) return m;
    if (!m || typeof m === "string" || (!m.lines.length && !m.ask && !m.left.length)) { all.left.push(missed[k].told); continue; }
    all.lines.push(...m.lines); all.left.push(...m.left); if (m.ask) { if (all.ask) all.left.push(m.ask.piece); else all.ask = m.ask; }
  }
  if (!all.lines.length && !all.ask && !all.left.length) all.left.push(...told.pieces.map((p) => p.told));
  return all;
}
/** One day, through the reader home uses, with its own danger check. */
async function read(told: Told, a: Asked, caller: Caller, eyes: Eyes): Promise<Day> {
  const r = await readLog({ words: told.words, language: a.language, now: told.now, zone: a.zone, medicines: a.medicines, ...(a.usual && { usual: a.usual }), ...(a.meals && { meals: a.meals }) }, caller, { ...eyes, danger: (words, u) => eyes.danger(words, { ...u, deadline: Date.now() + CHECK_BY, both: false }) });
  if ("danger" in r) return { danger: r.danger.sign };
  if ("unread" in r) return r.resting ? "resting" : r.checked ? "failed" : "held";
  const here = (l: { kind: string; happened_at: string }) => { const d = dayOf(l.happened_at, a.zone); return d === told.day || (l.kind === "sleep" && d === addDays(told.day, 1)); };
  /** What gave no day of its own was read as said now. It was told about this day, and it stays there, at its hour or in the middle of it. */
  const line = <L extends LogLine>(l: L): L => here(l) ? l : { ...l, happened_at: at(l) , time: "part" };
  const at = (l: { happened_at: string; time?: string }) => { const [h, m] = local(new Date(l.happened_at), a.zone).slice(11, 16).split(":").map(Number), minutes = l.time === "now" || h < 4 ? 780 : h * 60 + m; return new Date(Math.min(moment(told.day, minutes, a.zone).getTime(), a.now.getTime())).toISOString(); };
  const out = (l: (typeof r.lines)[number]): LogLine => line({ ...l, data: { ...l.data } as Record<string, unknown>, sure: CHECKED.includes(l.kind) ? "guess" : l.sure });
  return { day: told.day, lines: r.lines.map(out), left: r.left ?? [], ask: r.ask ? { about: r.ask.about, words: r.ask.words, piece: r.ask.piece, ...(r.ask.choices && { choices: r.ask.choices.map((c) => ({ words: c.words, lines: c.lines.map(out) })) }), ...(r.ask.rest && { rest: here(r.ask.rest) ? r.ask.rest : { ...r.ask.rest, happened_at: at(r.ask.rest) } }) } : null };
}
