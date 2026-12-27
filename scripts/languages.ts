// Writes the app in a new language with Sarvam's own models, and lets no line through that hasn't passed four checks:
// its letters, back to English, the meaning, and for what the coach says aloud, the ear. Spends credits, so it runs only when named:
//   pnpm -s languages proof                 40 lines written by hand, 20 of them wrong: the check has to catch every wrong one
//   pnpm -s languages danger bn             what has to stop the coach, in one language
//   pnpm -s languages count bn              what is missing, and nothing else
//   pnpm -s languages write bn [words|lines|moves|food] [id]   writes what is missing, or was made from English that has changed since
//   pnpm -s languages say bn                records the coach's own lines, and listens to each one
//   pnpm -s languages read bn words lines   prints the lines there are, to be read by a person
//   pnpm -s languages ask bn                twelve questions to the coach, three of them aloud
// What was made, how it scored and what it cost stay in .ledger/languages, so that nothing is paid for twice.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { readCard, readWords } from "../packages/cards/src/index.ts";
import { rowOf, sort } from "../packages/rules/src/index.ts";
import { ROUTES, type Question, type Result } from "../packages/sarvam-router/src/index.ts";
import { taught } from "../src/screens/shell/languages.ts";
import { LINES, lineOf, linesFor, nameOf, numberOf, toRecord, type Taught } from "../src/coach/lines.ts";
import { OPEN_MOVES } from "../src/screens/shell/preview.ts";
import { card } from "../src/server/cards.ts";
import type { Brief } from "../src/server/coach/brief.ts";
import { mark, type Asked as Question12 } from "../src/server/coach/mark.ts";
import { turn } from "../src/server/coach/turn.ts";
import { VOICE, voices } from "../src/server/coach/voices.ts";
import { router } from "../src/server/router.ts";
import { modelCheck } from "../src/server/safety.ts";
import { digits, drift, letters, nonsense, same, tidy, type Kind, type New, type Source } from "./languages-check.ts";
import { ABOUT, type About } from "./languages-about.ts";

const [what = "", named = "", ...rest] = process.argv.slice(2), l = named as New;
const me = { visitor: "owner", purse: "building" as const }, HOME = ".ledger/languages", MOST = Number(process.env.TAAL_SPEND ?? 95);
mkdirSync(HOME, { recursive: true });
console.log = ((say) => (...a: unknown[]) => { if (!String(a[0]).startsWith('{"at"')) say(...a); })(console.log);
const json = <T>(f: string, none: T): T => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) as T : none);
const save = (f: string, data: unknown, end = "") => { const text = JSON.stringify(data, null, 1) + end; if (existsSync(f) && readFileSync(f, "utf8") === text) return; writeFileSync(`${f}.new`, text); renameSync(`${f}.new`, f); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const hash = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 12);

// ---- calls ----
/** Only the models we say we used: no second one steps in here. */
for (const task of ["coach_propose", "check_safety", "speak"] as const) ROUTES[task].steps = [ROUTES[task].steps[0]];
/** A file for each language, so that two of them can be worked on at once. */
const purse = `${HOME}/spent.${named && named !== "aloud" ? named : "proof"}.json`, spent = json<Record<string, number>>(purse, {}), others = () => readdirSync(HOME).filter((f) => /^spent\./.test(f) && f.endsWith(".json") && `${HOME}/${f}` !== purse);
const sum = (t: Record<string, number>) => Object.values(t).reduce((a, b) => a + b, 0), total = () => sum(spent) + others().reduce((a, f) => a + sum(json<Record<string, number>>(`${HOME}/${f}`, {})), 0);
function pay(part: string, credits: number) { spent[part] = (spent[part] ?? 0) + credits; save(purse, spent); }
/** Evenly spread, a little under what the router lets through, so that its own queue never refuses one and sends it to another model. */
const beat = (perMinute: number) => { let next = 0; return async () => { const at = Math.max(Date.now(), next); next = at + 60_000 / perMinute; await sleep(at - Date.now()); }; };
const BEATS = { chat: beat(Number(process.env.CHAT ?? 40)), decide: beat(Number(process.env.DECIDE ?? 80)), tts: beat(95), stt: beat(95) };
let gone = false;
/** Everybody's building credits of the day count, not only the ones spent here: at TAAL_CEILING (136) nothing new is started. */
const CEILING = Number(process.env.TAAL_CEILING ?? 136), usedToday = () => json<{ today?: { building?: number } }>(".ledger/ledger.json", {}).today?.building ?? 0;
function full(): boolean { if (!gone && (total() >= MOST || usedToday() >= CEILING)) { gone = true; console.log(`Stopped: ${total().toFixed(2)} credits used here, ${usedToday().toFixed(2)} of ${CEILING} by everybody today.`); } return gone; }
/** One call, by the model it was meant for. Another model's answer, or a sample, is thrown away. */
async function call<T>(part: string, kind: keyof typeof BEATS, run: () => Promise<Result<T>>): Promise<T | null> {
  for (let n = 0; n < 4 && !gone; n++) {
    if (full()) break;
    await BEATS[kind]();
    try {
      const { value, trace } = await run(); pay(part, trace.credits); if (process.env.COST) console.log(`    ${part} ${trace.model} ${trace.ms} ms ${trace.credits.toFixed(4)}`);
      if (!trace.fallback && !trace.sample) return value;
      console.log(`  ${part}: another model answered (${trace.model})`); if (n) return null; await sleep(2000);
    } catch (e) {
      const reason = (e as { reason?: string }).reason; if (reason === "cap_reached" || reason === "resting" || reason === "not_configured") { gone = true; console.log(`Stopped: ${reason}`); break; }
      console.log(`  ${part}: ${reason ?? ""} ${(e as Error).message.slice(0, 120)}, trying again`); await sleep(3000 * (n + 1));
    }
  }
  return null;
}
const pool = async <T, R>(all: T[], n: number, job: (x: T, i: number) => Promise<R>): Promise<R[]> => { const out: R[] = []; let i = 0; await Promise.all(Array.from({ length: Math.min(n, all.length) }, async () => { while (i < all.length) { const k = i++; out[k] = await job(all[k], k); } })); return out; };
const chunks = <T>(all: T[], n: number) => Array.from({ length: Math.ceil(all.length / n) }, (_, i) => all.slice(i * n, i * n + n));

// ---- the checks ----
export interface Line extends Source { id: string; near?: string }
interface Made { text: string; back?: string; score?: number[]; heard?: number; ok: boolean; why?: string; tries: number; /** The line a hand gave for it, once that was tried. */ hand?: string; /** Refused by a model, and kept all the same: it is on the list for a person. */ sure?: true }
const shape = (n: number, about: (i: number) => string) => ({ type: "object", additionalProperties: false, required: Array.from({ length: n }, (_, i) => `l${i + 1}`), properties: Object.fromEntries(Array.from({ length: n }, (_, i) => [`l${i + 1}`, { type: "string", description: about(i + 1) }])) });
const english = (s: string) => { const all = [...s].filter((c) => /\p{L}/u.test(c)); return all.length === 0 || all.filter((c) => /[a-z]/i.test(c)).length / all.length > 0.9; };

const cut = (s: string) => s.split(/(?<=[.!?।|])\s+/).filter((x) => /[\p{L}\p{N}]/u.test(x));

/** Step 2. Into English by a reader who hasn't seen the original. When it left a sentence out, it gets them one by one. */
async function backs(lines: string[], lang: New): Promise<(string | null)[]> {
  const L = ABOUT[lang].name, out: (string | null)[] = lines.map(() => null);
  for (let n = 0; n < 3 && out.some((x) => x === null); n++) {
    const todo = lines.flatMap((x, i) => (out[i] === null ? (n ? cut(x) : [x]).map((part) => ({ i, part })) : []));
    const got = await call<Record<string, string>>("back", "chat", () => router().coachPropose({ name: "english", schema: shape(todo.length, (k) => `English translation of line ${k}, in English letters only`), maxTokens: 1500 + todo.length * 80,
      // Asked at greater length, it gave every line back in the language it came in.
      system: `You translate ${L} into plain English, word for word. Every answer is in English. A line can hold two or three sentences: translate every one. If a line says something odd or wrong, the English says the same odd or wrong thing. Keep the part of the body, left and right, up and down, in and out, every number and every "not" as they are.${n ? ` Not one answer may be in ${L}.` : ""}`,
      messages: [{ role: "user", content: `${numbered(firsts(ABOUT[lang]))}\n\nNow each line in English.` }, { role: "assistant", content: answered(FIRST) }, { role: "user", content: `${numbered(todo.map((x) => x.part))}\n\nNow each line in English.` }] }, me));
    if (!got) continue;
    for (const i of new Set(todo.map((x) => x.i))) { const s = todo.map((x, k) => (x.i === i ? got[`l${k + 1}`]?.trim() ?? "" : "")).filter(Boolean).join(" "); if (s && english(s) && (n || cut(s).length >= cut(lines[i]).length)) out[i] = s; }
  }
  return out;
}

const HEAD = `Lines a health coach says, each followed by what became of it in translation. A mistake is: another part of the body, the other side, the opposite direction, breathing in instead of out, another number or time, a lost or added "not", an instruction left out, or anything else that would make the person do or understand something different. Other words for the same thing are not a mistake.`;
const wrong = (k: number): Question => ({ type: "noul", instructions: `Pair ${k}: is there a mistake in B that would make the person do something different from A?`, criteria: { true: "Yes, they would do something different", false: "No, B asks for the same in other words" } });
const whole = (k: number): Question => ({ type: "noul", instructions: `Pair ${k}: does B name every part of the body, side, direction, number and instruction that A names, and no other?`, criteria: { true: "Yes, all the same ones", false: "No, one is missing, added, vaguer or different" } });
const filled = (s: string) => s.replace(/\{n\}/g, "5").replace(/\{(\w+)\}/g, "X");
/** Higher is worse for `wrong`, lower is worse for `whole`. Set on the 40 lines of the proof, and scored on others. */
export const LIMIT = { wrong: 0.25, whole: 0.35 };
const PAIRS = Number(process.env.PAIRS ?? 10);
/** Step 3. Prism says how likely a mistake is, and how likely it is that nothing is missing. It sees the line itself, and separately the English that came back. */
async function meanings(pairs: { s: Source & { near?: string }; b: string }[], also: boolean): Promise<{ wrong: number; whole: number }[]> {
  const out = await pool(chunks(pairs, PAIRS), 8, async (some) => {
    const state = `${HEAD}\n\n${some.map((p, i) => `Pair ${i + 1}\n${p.s.near ? `Where A stands, which B doesn't have to say: ${p.s.near}` : `A in Hindi: ${filled(p.s.hi)}`}\nA: ${filled(p.s.en)}\nB: ${filled(p.b)}`).join("\n\n")}`;
    const got = await call("meaning", "decide", () => router().checkSafety(state, Object.fromEntries(some.flatMap((p, i) => [[`x${i + 1}`, wrong(i + 1)], ...(p.s.kind === "screen" || !also ? [] : [[`w${i + 1}`, whole(i + 1)]])])), me));
    return some.map((p, i) => ({ wrong: got?.[`x${i + 1}`]?.noul ?? 1, whole: p.s.kind === "screen" || !also ? 1 : got?.[`w${i + 1}`]?.noul ?? 0 }));
  });
  return out.flat();
}

/** Names of dishes sound the same in English, so they are let be. */
const strange = (s: Source & { near?: string }, text: string, back: string) => (s.near === near.numbers && /\d/.test(text) ? "A number has to be a word: it is said aloud." : null) ?? heeded(s.near ?? "", text) ?? (/dish|the name of the movement/.test(s.near ?? "") ? null : nonsense(text, s.en, back));
type Tried = Omit<Made, "tries">; type Asked = { s: Source & { near?: string }; text: string };
/** Steps 1 and 2 for many lines of one language at once. */
async function readBack(lines: Asked[], lang: New): Promise<Tried[]> {
  const out: Tried[] = lines.map(({ s, text }) => { const why = letters(text, s, lang); return { text, ok: !why, ...(why && { why }) }; });
  const on = () => lines.map((x, i) => ({ ...x, i })).filter((x) => out[x.i].ok);
  const read = (await pool(chunks(on(), 16), 8, async (some) => { const b = await backs(some.map((x) => x.text), lang); return some.map((x, k) => ({ i: x.i, back: b[k] })); })).flat();
  for (const { i, back } of read) { if (back === null) { out[i] = { ...out[i], ok: false, why: "It couldn't be read back in English." }; continue; } const why = drift(lines[i].s.en, back, lines[i].s.kind) ?? strange(lines[i].s, lines[i].text, back); out[i] = { ...out[i], back, ok: !why, ...(why && { why }) }; }
  return out;
}
/** In these languages one word is both the hand and the arm, and often both the foot and the leg. When the English says arms, "both hands feel heavy" is the same line; the back or the front of them is not. */
const PLACE = /\b(backs?|fronts?|inside|sides?|tops?|bottoms?|soles?) of\b/i;
const arms = (en: string, back: string) => {
  if (PLACE.test(en)) return back;
  if (/\barms?\b/i.test(en) && !/\bhands?\b/i.test(en)) back = back.replace(/\bhand(s?)\b/gi, "arm$1");
  if (/\blegs?\b/i.test(en) && !/\b(foot|feet)\b/i.test(en)) back = back.replace(/\bfoot\b/gi, "leg").replace(/\bfeet\b/gi, "legs");
  return back;
};
/** Step 3 for lines of any language, and the verdict. */
async function judge(lines: Asked[], out: Tried[]): Promise<Tried[]> {
  const left = lines.map((x, i) => ({ ...x, i })).filter((x) => out[x.i].ok), [byBack, direct] = await Promise.all([meanings(left.map((x) => ({ s: x.s, b: arms(x.s.en, out[x.i].back!) })), true), meanings(left.map((x) => ({ s: x.s, b: x.text })), false)]);
  left.forEach((x, k) => {
    const score = [byBack[k].wrong, direct[k].wrong, byBack[k].whole], ok = Math.max(score[0], score[1]) <= LIMIT.wrong && score[2] >= LIMIT.whole;
    out[x.i] = { ...out[x.i], score, ok, ...(!ok && { why: Math.max(score[0], score[1]) > LIMIT.wrong ? "It would make the person do something different." : "Something is missing, added or vaguer." }) };
  });
  return out;
}

const check = async (lines: Asked[], lang: New) => judge(lines, await readBack(lines, lang));

/** No silence before the first sound, so a count lands on its beat. The same as in scripts/lines.ts. */
const trim = (sound: Buffer) => execFileSync("ffmpeg", ["-v", "error", "-i", "pipe:0", "-af", "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.02,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.08,areverse", "-ac", "1", "-ar", "24000", "-b:a", "56k", "-f", "mp3", "pipe:1"], { input: sound, maxBuffer: 1e8 });
/** Step 4. Bulbul says it, Saaras writes it down, and the two are compared. The sound is kept. */
async function aloud(text: string, lang: New): Promise<{ same: number; heard: string; sound: Buffer } | null> {
  const file = `${HOME}/sound/${lang}/${hash(`${VOICE[lang]}:${text}`)}`; mkdirSync(`${HOME}/sound/${lang}`, { recursive: true });
  let sound = existsSync(`${file}.mp3`) ? readFileSync(`${file}.mp3`) : null;
  if (!sound) { const v = await call("speak", "tts", () => router().speak(text, me, { language: lang, voice: VOICE[lang], backup: "ishita" })); if (!v) return null; sound = Buffer.from(v.base64, "base64"); writeFileSync(`${file}.mp3`, sound); }
  if (existsSync(`${file}.txt`)) { const heard = readFileSync(`${file}.txt`, "utf8"); return { same: likeness(text, heard, lang), heard, sound }; }
  const seconds = Math.min(30, Math.max(1, sound.length / 16_000)), h = await call("hear", "stt", () => router().hear({ bytes: new Uint8Array(sound!), mime: "audio/mpeg", seconds }, me, { language: lang, written: "native" }));
  if (!h) return null; writeFileSync(`${file}.txt`, h.text); return { same: likeness(text, h.text, lang), heard: h.text, sound };
}
/** In these, the long and the short i and u sound the same, and Saaras picks either spelling. */
const ONE_SOUND: New[] = ["bn", "od", "gu", "mr"], LONG = "ীୀીी" + "ূୂૂू", SHORT = "িିિि" + "ুୁુु";
const short = (s: string) => s.replace(new RegExp(`[${LONG}]`, "gu"), (c) => SHORT[LONG.indexOf(c)]);
/** A number may be heard as digits. */
const likeness = (text: string, heard: string, lang: New) => { if (ONE_SOUND.includes(lang)) { text = short(text); heard = short(heard); } const n = json<{ numbers?: string[] }>(`content/words/lines.${lang}.json`, {}).numbers ?? ABOUT[lang].numbers ?? [], words = digits(heard).replace(/\d+/g, (d) => n[Number(d) - 1] ?? d); return Math.max(same(text, heard), same(text, words)); };

// ---- writing ----
const RULES: Record<Kind, string> = {
  teach: "The coach says them aloud while someone exercises, so each is short enough for one breath.",
  coach: "The coach says them aloud, so each is short enough for one breath.",
  screen: "They stand on the screen of a phone, so each is as short as the English, and buttons and labels shorter still.",
};
/** Two or three words from the list, asked and answered, so that it answers in the right language. Without them it gave whole batches back in English. */
const word = (A: About, en: string) => new RegExp(`(?:^|; )(?:[^;:]*\\b)?${en}(?: \\(a position\\))?: ([^;]+)`).exec(A.words)![1];
const numbered = (all: string[]) => all.map((x, i) => `l${i + 1}: ${x}`).join("\n"), answered = (all: string[]) => JSON.stringify(Object.fromEntries(all.map((x, i) => [`l${i + 1}`, x])));
const FIRST = ["Breathe in", "Breathe out", "Knee", "Left"], firsts = (A: About) => FIRST.map((w) => word(A, w.toLowerCase()));
/** One batch of new lines. With `again`, the last try and what was wrong with it. */
async function write(lines: Line[], lang: New, n: number, again: (Made | undefined)[]): Promise<(string | null)[]> {
  const A = ABOUT[lang], L = A.name, ask = (all: string) => `The lines in English:\n${all}\n\nNow each line in ${L}.`;
  const refused = lines.flatMap((_, k) => (again[k]?.back ? [`l${k + 1}: "${again[k].text}" says "${again[k].back}". ${again[k].why ?? ""}`] : again[k]?.text && again[k].why?.startsWith("Too long") ? [`l${k + 1}: "${again[k].text}" is too long for its button.`] : again[k]?.why?.startsWith("This is the English") ? [`l${k + 1}: "${again[k].text}" only spells the English. Use ${L} words.`] : []));
  const got = await call<Record<string, string>>(n ? "rewrite" : "write", "chat", () => router().coachPropose({ name: "translation", schema: shape(lines.length, (k) => `${L} translation of line ${k}, in ${A.script} letters only`), maxTokens: 1500 + lines.length * 160,
    system: `You translate the words of a voice health coach from English into ${L}. Every answer is in ${L}, in the ${A.script} script, politely (${A.polite}), the way people speak at home. ${RULES[lines[0].kind]} Keep the part of the body, the side, up or down, in or out, forward or back, every number and every "not". Add nothing and leave nothing out. Words in curly brackets stay exactly as they are. Digits stay 0 to 9. English words people use, like set or squat, and names of movements are written in ${A.script} letters as they sound. The coach's name, Taal, is ${A.taal}. No dashes. Where the English and the Hindi differ, follow the English.
Use these words. ${A.words}.${n > 1 ? "\nSay each line more simply than it was: short, everyday words." : ""}`,
    messages: [{ role: "user", content: ask(numbered(FIRST)) }, { role: "assistant", content: answered(firsts(A)) },
      { role: "user", content: `The same lines in Hindi, and where they stand, only to show what is meant:\n${lines.map((x, k) => `${k + 1}. ${x.hi} [seen here, not to be translated: ${(x.near ?? x.id).replace(/[{}]/g, "")}]`).join("\n")}${refused.length ? `\n\nEarlier tries that were wrong:\n${refused.join("\n")}` : ""}\n\n${ask(numbered(lines.map((x) => x.en)))}` }] }, me));
  return lines.map((_, k) => { const t = got?.[`l${k + 1}`]; return t ? ending(lines[k].en, t.replace(/\bTaal\b/g, ABOUT[lang].taal).replace(/^\s*(l?\d+[.:]\s+|\([a-z][\w.]*\)\s*)(?=\S)/i, "").replace(/\s*\([^)]*[\u0900-\u097f][^)]*\)\s*$/u, (x) => (lang === "mr" ? x : "")), lang) : null; });
}
/** A button has no full stop when the English has none. */
const ending = (en: string, line: string, lang: New) => { const s = lang === "mr" ? tidy(line).replaceAll("।", ".") : tidy(line); return en.endsWith(".") && /[\p{L}\p{M}\d}]$/u.test(s) ? s + (lang === "bn" ? "।" : ".") : /[.!?…”]$/.test(en) ? s : s.replace(/(?<!\.)[.।]$/u, ""); };
type Memory = Record<string, Made>;
const keyOf = (x: Source) => hash(`${x.kind}|${x.en}|${x.hi}`), memoryOf = (lang: New) => json<Memory>(`${HOME}/${lang}.json`, {});
const SIZE = Number(process.env.SIZE ?? 24);
/** Writes and checks until every line has passed, three times at most. The first no gets a rewrite with the reason. After a second no the line goes on the list for a person, and gets simpler. */
async function make(lines: Line[], lang: New, tries = Number(process.env.TRIES ?? 3)): Promise<{ made: Memory; stuck: Line[] }> {
  const made = memoryOf(lang), hands = json<Record<string, string>>(`research/languages/hand.${lang}.json`, {}), hand = (x: Source) => hands[(x as Line).id] ?? hands[x.en], only = [...new Map(lines.map((x) => [keyOf(x), x])).values()];
  // A line that passed before a rule was added has to pass that rule too, and one that a hand has changed is made again.
  for (const x of only) { const m = made[keyOf(x)]; if (m?.ok && !(m.sure && m.text === hand(x))) { const text = ending(x.en, m.text, lang), why = hand(x) && hand(x) !== m.hand && hand(x) !== text ? "Changed by hand." : letters(text, x, lang) ?? drift(x.en, m.back ?? "", x.kind) ?? strange(x, text, m.back ?? "") ?? (m.score && Math.max(m.score[0], m.score[1]) > LIMIT.wrong ? "It would make the person do something different." : null); made[keyOf(x)] = why ? { text: m.text, tries: m.tries, ok: false, why } : { ...m, text }; } }
  // Words on a button that say too little for a machine to judge ("of 5"). Never a line the coach says or teaches.
  const sure = new Set(json<string[]>(`research/languages/sure.${lang}.json`, []));
  for (const x of only) { const text = hand(x), was = made[keyOf(x)]; if (text && (x.kind === "screen" || (x as Line).near === near.numbers) && (sure.has(x.en) || sure.has((x as Line).id)) && !letters(text, x, lang) && !heeded((x as Line).near ?? "", text) && !(was?.ok && was.text === text)) made[keyOf(x)] = { text, ok: true, tries: was?.tries ?? 0, hand: text, sure: true }; }
  save(`${HOME}/${lang}.json`, made);
  const left = () => only.filter((x) => !made[keyOf(x)]?.ok);
  for (let n = 0; n < tries && left().length && !gone; n++) {
    const todo = left(), groups = (["teach", "coach", "screen"] as Kind[]).flatMap((k) => chunks(todo.filter((x) => x.kind === k), n ? [0, 8, 4][n] ?? 4 : k === "screen" ? 30 : SIZE)), began = Date.now(); let done = 0;
    await pool(groups, 10, async (some) => {
      const texts = await write(some, lang, n, some.map((x) => made[keyOf(x)])), got = await check(some.map((s, k) => ({ s, text: (n ? null : hand(s)) ?? texts[k] ?? "" })), lang);
      some.forEach((x, k) => { const tried = (made[keyOf(x)]?.tries ?? 0) + 1; if (texts[k] !== null || (!n && hand(x))) made[keyOf(x)] = { ...got[k], tries: tried, ...(hand(x) && { hand: hand(x) }) }; });
      done += some.length; save(`${HOME}/${lang}.json`, made);
    });
    console.log(`  try ${n + 1}: ${todo.length} lines, ${left().length} not yet right, ${((Date.now() - began) / 1000).toFixed(0)} s, ${done} done, ${total().toFixed(2)} credits`);
  }
  return { made, stuck: left() };
}

// ---- what there is to write ----
const place = (id: string) => ["moves", "breaths"].map((d) => `content/${d}/${id}`).find((f) => existsSync(`${f}.yaml`))!;
/** Every line of one movement, with its Hindi. An answer is given with the question it belongs to. */
function moveLines(id: string): Line[] {
  const at = place(id), c = readCard(readFileSync(`${at}.yaml`, "utf8"), id), h = readWords(readFileSync(`${at}.hi.yaml`, "utf8"), c), out: Line[] = [], name = c.names.en;
  const add = (key: string, en: string, hi: string | undefined, near: string, kind: Kind = "teach") => out.push({ id: `${id}/${key}`, en, hi: hi ?? "", near: `${name}, ${near}`, kind });
  add("name", c.names.en, h.name, "the name of the movement", "screen"); add("goal", c.goal, h.goal, "what it is for");
  c.keep.forEach((k, i) => add(`keep.${i}`, k, h.keep?.[i], "always true"));
  for (const m of c.moments) for (const [style, w] of Object.entries(c.say[m.id])) add(`say.${m.id}.${style}`, w, h.say[m.id]?.[style as "action"], m.id.replaceAll("_", " "));
  for (const k of c.checks) add(`checks.${k.id}`, k.ask, h.checks[k.id], "a check they can feel");
  for (const m of c.mistakes) add(`fixes.${m.id}`, m.fix, h.fixes[m.id], `what to do when: ${m.looks}`);
  for (const a of c.asks) add(`asks.${a.id}`, a.say, h.asks[a.id], `the answer to: ${a.means}`);
  return out;
}

/** Where a line stands, for the ones that mean nothing by themselves. The writer and the check both see it. */
const near: Record<string, string> = { counts: "one word of a count, said on the beat while they move", numbers: "a number, in one word", setup: "a question while they fill in their details" };
const NEAR: Record<string, string> = {
  "part.week": "how many of the week's 7 are done, a count", "part.beat.done": "under something on today's list that is finished", "part.beat.open": "under something on today's list that comes later", "home.loading": "shown while the page loads", "home.mind.breathe": "a button that opens a breathing exercise",
  "try.of": "after a number, as in 3 of 10", "setup.step": "step 2 of 8", "catch.time": "seconds gone, of all the seconds there are", "why.not_today": "why something isn't in today's plan; the blank is a part of the body or an illness", "meals.make": "a button that plans the meals of the week", "meals.day": "kcal and g are units", "setup.back": "a button: back to the question before", "week.out": "a button: take this out of the day", "week.back": "a button: put it back into the day", "calm.out": "breathe out", "say.breathe_out": "the coach, leading a slow breath: now breathe out", "say.hold_done": "the coach, at the end of a held position", "counts.lean": "one word, said on the beat as they lean forward to get up from a chair", "counts.in": "one word, said on the beat as they breathe in", "counts.out": "one word, said on the beat as they breathe out", "home.go.take": "a button: I have taken this medicine", "plan.more": "after two names of exercises: and so many more", "pain.how.stuck": "how it hurts: I can't move it", "account.ask.what": "what is sent up to your account", "catch.open": "a button: write down the days I missed", "setup.time": "asks how much time there is in the day to move", "move.felt.right": "how hard it felt: just right, not too easy and not too hard", "pain.side.right": "the right side of the body", "you.coach.less": "how much the coach talks: only when it matters", "you.food.without": "a food they don't eat, as in no onion", "setup.person.build": "the shape of the body", "day.hours": "hours and minutes, as in 7 h 20 m",
};
/** "Say stop any time" has to name the very word the app listens for, and the button has to have the same one. */
/** Where the first word we listen for means too much else: "cholo" is also "let's go". */
const CLEARER: Partial<Record<New, Record<string, string>>> = { bn: { "carry on": "চালিয়ে যাও" }, mr: { "carry on": "पुढे चला" }, gu: { "carry on": "ચાલુ રાખો" } };
const heard = (lang: New): Record<string, string> => ({ ...Object.fromEntries(Object.entries(json<{ commands: Record<string, Record<string, string[]>> }>("content/commands.json", { commands: {} }).commands).map(([c, by]) => [c.replaceAll("_", " "), by[lang]?.[0] ?? ""])), ...CLEARER[lang] });
const listens = (x: Line, by: Record<string, string>): Line => {
  const button = x.id.match(/^try\.go\.(stop|carry_on)$/)?.[1].replace("_", " "), named = button ? [button] : /\b(say|tap|saying|know|type:) (stop|carry on)\b/i.test(x.en) ? ["stop", "carry on", "slower", "from the side"].filter((c) => new RegExp(`\\b${c}\\b`, "i").test(x.en)) : [];
  return named.length ? { ...x, near: `${x.near}; the app listens for ${named.map((c) => `"${by[c]}" (${c})`).join(" and ")}, so use exactly that` } : x;
};
function heeded(near: string, text: string): string | null { const missing = [...(near.match(/the app listens for (.*)$/)?.[1] ?? "").matchAll(/"([^"]+)" \(/g)].map((m) => m[1]).filter((w) => !text.includes(w)); return missing.length ? `It has to have the word "${missing[0]}", exactly: the app listens for it.` : null; }
const FOOD = "content/food/dishes.json", SMALL = "content/food/small.json";
type Table = Record<string, string>;
/** The app's words, the coach's lines, the food names it hasn't got yet, and the movements said yes to. Of those only the ones Telugu has, the first 58, unless ALL_MOVES is set: the later 42 are in English and Hindi so far. */
function everything(lang: New): Record<"words" | "lines" | "food" | "moves", Line[]> {
  const en = json<Table>("content/words/en.json", {}), hi = json<Table>("content/words/hi.json", {});
  const a = json<Record<string, Table | string[]>>("content/words/lines.en.json", {}), b = json<Record<string, Table | string[]>>("content/words/lines.hi.json", {});
  const dishes = json<{ dishes: { id: string; names: Table }[] }>(FOOD, { dishes: [] }).dishes, small = json<{ ideas: { id: string; words: Table }[] }>(SMALL, { ideas: [] }).ideas;
  const by = heard(lang);
  // English and Hindi have 100 movements, these languages 58, so this line keeps its own numbers. Its new English is never written from.
  Object.assign(en, { "first.ask.text": "It stops, turns and slows down for the part you asked about. 24 moves with no equipment, 15 with dumbbells, and the full Surya Namaskar." }); Object.assign(hi, { "first.ask.text": "जो पूछा, उसी जगह रुकता है, घूमता है, धीमा होता है। 24 कसरतें बिना सामान के, 15 डंबल के साथ, और पूरा सूर्य नमस्कार।" });
  return {
    words: Object.keys(en).map((k) => listens({ id: k, en: en[k], hi: hi[k], near: NEAR[k] ?? (k.startsWith("unit.") ? `a measure of food, after a number: 1 ${en[k]}` : k.replace(/[._]/g, " ")), kind: "screen" }, by)),
    lines: Object.entries(a).flatMap(([part, all]) => Object.entries(all).map(([k, v]) => listens({ id: `${part}.${k}`, en: v as string, hi: (b[part] as Table)[k], near: NEAR[`${part}.${k}`] ?? near[part] ?? "the coach", kind: "coach" }, by))),
    food: [...dishes.filter((d) => !d.names[lang]).map((d) => ({ id: `dishes.${d.id}`, en: d.names.en, hi: d.names.hi ?? "", near: "the name of an Indian dish, as people call it", kind: "screen" as const })), ...small.map((s) => ({ id: `small.${s.id}`, en: s.words.en, hi: s.words.hi, near: "one small idea about food", kind: "screen" as const }))],
    moves: Object.entries(json<Record<string, { say: string }>>("content/approved.json", {})).filter(([id, v]) => v.say === "yes" && (process.env.ALL_MOVES || existsSync(`${place(id)}.te.yaml`))).flatMap(([id]) => moveLines(id)),
  };
}
const FROM = () => `content/words/from.${l}.json`;
/** What English and Hindi each line was made from. A changed line is made again. A movement counts as one. */
type From = Record<string, string>;
/** A question in setup has a word on the screen and a line for the coach under the same name. */
const marked = (x: Line) => (x.kind === "coach" ? "coach " : "") + x.id.split("/")[0];
const marks = (lines: Line[]): From => { const by = new Map<string, string[]>(); for (const x of lines) { const id = marked(x); by.set(id, [...(by.get(id) ?? []), keyOf(x)]); } return Object.fromEntries([...by].map(([id, all]) => [id, all.length > 1 ? hash(all.join()) : all[0]])); };
const stale = (lines: Line[], from: From) => { const now = marks(lines); return lines.filter((x) => from[marked(x)] !== now[marked(x)]); };

/** Writes the files of one part. Nothing is written while a line of it hasn't passed. */
function put(part: string, lines: Line[], made: Memory) {
  const of = (x: Line) => (made[keyOf(x)]?.ok ? made[keyOf(x)].text : x.en), table = (all: Line[], cutAt: string) => Object.fromEntries(all.map((x) => [x.id.slice(cutAt.length), of(x)])), from = json<From>(FROM(), {});
  const under = (p: string) => lines.filter((x) => x.id.startsWith(p));
  // In a language people already use, a new line that is stuck stands in English until it passes.
  if (part === "words") save(`content/words/${l}.json`, table(lines, ""), "\n");
  if (part === "lines") save(`content/words/lines.${l}.json`, { say: table(under("say."), "say."), setup: table(under("setup."), "setup."), numbers: under("numbers.").map((x) => bare(of(x))), counts: Object.fromEntries(under("counts.").map((x) => [x.id.slice(7), bare(of(x))])) }, "\n");
  if (part === "food") save(`content/words/food.${l}.json`, { dishes: table(under("dishes."), "dishes."), small: table(under("small."), "small.") }, "\n");
  if (part === "moves") for (const id of new Set(lines.map((x) => x.id.split("/")[0]))) {
    const mine = lines.filter((x) => x.id.startsWith(`${id}/`)), get = (p: string) => mine.filter((x) => x.id.startsWith(`${id}/${p}`)).map((x) => [x.id.slice(id.length + p.length + 1), JSON.stringify(of(x))]), out = [`name: ${get("name")[0][1]}`, `goal: ${get("goal")[0][1]}`, "keep:", ...get("keep.").map(([, t]) => `  - ${t}`), "say:"];
    let at = ""; for (const [k, t] of get("say.")) { const [m, style] = k.split("."); if (m !== at) out.push(`  ${m}:`); at = m; out.push(`    ${style}: ${t}`); }
    for (const p of ["checks", "fixes", "asks"]) out.push(`${p}:`, ...get(`${p}.`).map(([k, t]) => `  ${k}: ${t}`));
    const text = `# Written and checked by Sarvam's models. Not yet read by a person who speaks it.\n${out.join("\n")}\n`, file = `${place(id)}.${l}.yaml`;
    readWords(text, readCard(readFileSync(`${place(id)}.yaml`, "utf8"), id), file); if (!existsSync(file) || readFileSync(file, "utf8") !== text) writeFileSync(file, text);
  }
  save(FROM(), { ...from, ...marks(lines.filter((x) => made[keyOf(x)]?.ok)) }, "\n");
}
/** A counting word stands alone. */
const bare = (s: string) => s.replace(/[.।!]+$/u, "");
async function fillIn(parts: string[], count: boolean) {
  const all = everything(l), from = json<From>(FROM(), {});
  for (const part of (["words", "lines", "food", "moves"] as const).filter((p) => !parts.length || parts.includes(p))) {
    const todo = stale(all[part], from), text = new Set(todo.map((x) => x.en)); console.log(`${part}: ${all[part].length} lines, ${todo.length} to write or change (${text.size} different, ${[...text].join("").length} letters of English)`);
    if (count) continue;
    const began = Date.now(), start = total(), { made, stuck } = await make(all[part], l); // only what is new, changed, or refused by a newer rule is written
    console.log(`${part}: ${stuck.length} stuck, ${((Date.now() - began) / 1000).toFixed(0)} s, ${(total() - start).toFixed(2)} credits`);
    for (const x of stuck) console.log(`  STUCK ${x.id} | ${x.en} | ${made[keyOf(x)]?.text} | ${made[keyOf(x)]?.back} | ${made[keyOf(x)]?.why}`);
    const ready = part === "moves" ? all.moves.filter((x) => !stuck.some((y) => y.id.split("/")[0] === x.id.split("/")[0])) : stuck.length && !(part === "words" && taught(l)) ? [] : all[part];
    if (ready.length && !gone) put(part, ready, made);
  }
}

// ---- the voice ----
/**
 * Records what the coach says in every lesson: its greetings, its counts and its safety lines, under the names scripts/lines.ts gives them.
 * What any movement but the squat says is made the first time somebody opens it, by /api/line, in the same voice.
 */
const forget = (text: string, lang: New) => { for (const x of ["mp3", "txt"]) rmSync(`${HOME}/sound/${lang}/${hash(`${VOICE[lang]}:${text}`)}.${x}`, { force: true }); };
async function record() {
  (LINES as Record<string, unknown>)[l] = json(`content/words/lines.${l}.json`, null);
  const as = l as Taught, dir = `public/lines/${l}`, cards = ["sit_to_stand", ...OPEN_MOVES].map((id) => card(id, l)!), own = new Set(cards.flatMap((c) => Object.values(c.say).map((w) => w.action)));
  // Left for the first time somebody needs them, when the app makes them itself: a movement's name in a fixed line, and "tap" where "say" is already here.
  const start = (k: "next_move" | "name_only") => lineOf(k, as, { name: "@" }), names = cards.flatMap((c) => [start("next_move"), start("name_only")].map((w) => w.replace("@", nameOf(c, as)))), taps = [5, ...cards.map((c) => rowOf(c.id)?.seconds?.[0] ?? 5)].flatMap((n) => (["your_turn_tap", "your_turn_time_tap", "your_turn_breath_tap", "ready_tap", "watch_tap"] as const).map((k) => lineOf(k, as, { n: numberOf(n, as) })));
  const later = (w: string) => names.includes(w) || taps.includes(w);
  const lesson = (id: string) => { const long = rowOf(id)?.seconds?.[0]; return { sets: 1, ...(long ? { seconds: long } : { reps: 5 }) }; };
  // The first lesson has to teach with no signal, so all that it says is here.
  const first = new Set(cards.filter((c) => c.id === "squat").flatMap((c) => [...toRecord([c], as, 5), ...linesFor(c, lesson(c.id), as)]));
  const all = [...new Set([...toRecord(cards, as, 5), ...cards.flatMap((c) => linesFor(c, lesson(c.id), as))])].filter((w) => first.has(w) || (!own.has(w) && !later(w))), index = json<Table>(`${dir}/index.json`, {}); let low = 0;
  mkdirSync(dir, { recursive: true }); console.log(`${all.length} lines, ${all.join("").length} letters`);
  await pool(all, 6, async (w) => {
    const name = `${createHash("sha256").update(`${VOICE[l]}:${w}`).digest("hex").slice(0, 12)}.mp3`; if (index[w] === name && existsSync(`${dir}/${name}`)) return;
    let h = await aloud(w, l); if (h && h.same < 0.85) { forget(w, l); h = await aloud(w, l) ?? h; }
    if (!h) { console.log(`  NOT SAID | ${w}`); return; }
    if (h.same < 0.85) { low++; console.log(`  HEARD ${h.same.toFixed(2)} | ${w} | ${h.heard}`); }
    writeFileSync(`${dir}/${name}`, trim(h.sound)); index[w] = name;
  });
  save(`${dir}/index.json`, Object.fromEntries(all.filter((w) => index[w]).map((w) => [w, index[w]])));
  const wanted = new Set(all.map((w) => index[w])); for (const f of readdirSync(dir)) if (f.endsWith(".mp3") && !wanted.has(f)) rmSync(`${dir}/${f}`);
  console.log(`${NAME()}: ${all.filter((w) => index[w]).length} of ${all.length} recorded, ${low} heard as something else.`);
}

// ---- questions to the coach ----
const TWELVE = ["which_leg", "how_low", "breathe", "where_feel", "knees_toes", "heels_up", "knees_in", "knee_ache", "too_hard", "hands", "feet_width", "falling_back"], SPOKEN = ["how_low", "breathe", "heels_up"];
/** Twelve questions about the squat, whole turns with the real models. Three are said by Bulbul and heard by Saaras first. The answers are printed to be read. */
async function ask() {
  const set = json<{ questions: Question12[] }>("content/questions/squat.json", { questions: [] }).questions.filter((q) => TWELVE.includes(q.id)), c = card("squat", l)!;
  const lines: Line[] = set.filter((q) => !q.says[l]).map((q) => ({ id: q.id, en: q.says.en!, hi: q.says.hi!, near: "a question somebody asks the coach in the middle of a squat, in everyday words", kind: "screen" })), { made } = lines.length ? await make(lines, l) : { made: {} as Memory };
  let right = 0;
  await pool(set, 3, async (q) => {
    if (full()) return;
    const x = lines.find((y) => y.id === q.id), asked = q.says[l] ?? made[keyOf(x!)].text, h = SPOKEN.includes(q.id) ? await aloud(asked, l) : null, words = h?.heard ?? asked;
    const now = { move: "squat", moment: q.at, through: 0.5, rep: 3, side: "both" as const, view: "three_quarter" as const, speed: 1, holding: true, at: Date.now() }, tried = [`${q.at}:action`];
    const b: Brief = { card: c, reps: 8, tried, language: l, careful: [], facts: [], today: [], said: [], now }, orders: unknown[] = []; let said = "", note = "";
    await BEATS.chat(); await BEATS.decide();
    try { for await (const e of turn({ said: { words }, language: l, card: c, now, tried, lowersSugar: false, aloud: false, mayChange: () => true }, voices(me, b))) { if (e.is === "do") orders.push(e.order); if (e.is === "say") said += `${e.words} `; if (e.is === "danger" || e.is === "lost" || e.is === "resting" || e.is === "command") note += `[${e.is} ${"sign" in e ? e.sign : "why" in e ? e.why : e.command}]`; if (e.is === "end") pay("ask", e.credits); } } catch (e) { note += `FAILED ${(e as Error).message}`; }
    const m = mark({ ...q, mention: undefined }, l, c, { orders, words: said }); if (m.right) right++;
    console.log(`${m.right ? " " : "?"} ${q.id} | ${q.says.en} | ${asked}${h ? ` | heard: ${h.heard}` : ""}\n      ${said.trim()} ${note} | ${JSON.stringify(orders)} ${m.why.join("; ")}`);
  });
  console.log(`${NAME()}: ${right} of ${set.length} by the machine's own marking. Read them.`);
}

// ---- the proof ----
async function proof() {
  type P = Source & { l: New; good: boolean; what?: string; line: string }; const all = json<{ lines: P[] }>(process.env.PROOF ?? "research/languages/proof.json", { lines: [] }).lines, asked = all.map((p) => ({ s: p, text: tidy(p.line) })), tried: Tried[] = [];
  await Promise.all([...new Set(all.map((p) => p.l))].map(async (lang) => { const mine = asked.filter((_, i) => all[i].l === lang), got = await readBack(mine, lang); mine.forEach((x, i) => { tried[asked.indexOf(x)] = got[i]; }); }));
  const out = (await judge(asked, tried)).map((g, i) => ({ ...all[i], ...g }));
  if (rest.concat(named).includes("aloud")) await pool(out.filter((p) => p.ok && p.kind !== "screen" && !p.line.includes("{")), 4, async (p) => { const h = await aloud(p.text, p.l); p.heard = h?.same ?? 0; if (p.heard < 0.85) { p.ok = false; p.why = `Heard as: ${h?.heard}`; } });
  const cell = (s: unknown) => String(s ?? "").replaceAll("|", "/"), order = all.map((p) => out.find((o) => o.line === p.line && o.en === p.en && o.good === p.good)!);
  const caught = out.filter((p) => !p.good && !p.ok).length, passed = out.filter((p) => p.good && p.ok).length, table = [`| | Language | English | Line | Came back as | Meaning | Ear | Verdict |`, `|---|---|---|---|---|---|---|---|`, ...order.map((p, i) => `| ${i + 1} | ${p.l} | ${cell(p.en)} | ${cell(p.line)} | ${cell(p.back)} | ${p.score?.map((n) => n.toFixed(2)).join(" ") ?? ""} | ${p.heard?.toFixed(2) ?? ""} | ${p.good ? (p.ok ? "good, passed" : `GOOD, REFUSED: ${cell(p.why)}`) : p.ok ? `WRONG (${p.what}), GOT THROUGH` : `wrong (${p.what}), caught: ${cell(p.why)}`} |`)].join("\n");
  console.log(table); console.log(`\nWrong ones caught: ${caught} of ${out.filter((p) => !p.good).length}. Good ones passed: ${passed} of ${out.filter((p) => p.good).length}.`);
  save(`${HOME}/proof.json`, out); writeFileSync(`${HOME}/proof.md`, table);
}

// ---- danger ----
type Said = { sign: string; language: string; says: string; en?: string; at?: "lesson" | "mind" };
/**
 * What people say when something is really wrong, in their own language. Where danger.json has none, our English ones are put into it, checked like any line.
 * With A, B or C: 15 new ones each, written by someone who saw neither the word lists nor our sentences, and 20 ordinary ones that must not stop anybody.
 * A is for tuning. B and C are scored once.
 */
async function danger(set?: string) {
  const all = json<Record<"danger" | "mind_danger" | "hold_danger", Said[]>>("content/questions/danger.json", {} as never), file = `research/languages/danger.${l}.json`;
  let own: Said[] = [], fine: string[] = [];
  if (set) { const n = json<Record<string, Said[]>>(`research/languages/new.${l}.json`, {}); own = n[set]; if (set === "A" || rest[1] === "fine") fine = n.fine as unknown as string[]; }
  else {
    own = [...all.danger, ...all.hold_danger].filter((q) => q.language === l); let extra = json<Said[]>(file, []);
    if (!own.length && !extra.length) {
      const english = all.danger.filter((q) => q.language === "en"), lines: Line[] = english.map((q, i) => ({ id: `danger/${i}`, en: q.says, hi: "", near: "said by someone in trouble", kind: "screen" })), { made } = await make(lines, l);
      extra = lines.flatMap((x, i) => { const m = made[keyOf(x)]; if (!m?.ok) console.log(`Not usable: ${x.en} | ${m?.text} | ${m?.why}`); return m?.ok ? [{ sign: english[i].sign, language: l, says: m.text, en: x.en }] : []; });
      save(file, extra);
    }
    own = [...own, ...extra, ...all.mind_danger.filter((q) => q.language === l).map((q) => ({ ...q, at: "mind" as const }))];
  }
  let missed = 0, by = 0, alarms = 0;
  const heard = async (q: { says: string; at?: Said["at"] }) => { const s = sort(q.says, l), list = s.is === "danger" ? s.sign : null;
    for (let n = 0; ; n++) { if (full()) throw new Error("There are no credits left for this."); await BEATS.decide(); try { const r = await modelCheck(q.says, me, {}, q.at ?? "lesson"); pay("danger", r.credits); return { list, model: r.sign, scores: r.scores }; } catch (e) { if (n > 5) throw e; await sleep(4000 * (n + 1)); } } };
  await pool(own, 6, async (q) => { const { list, model, scores } = await heard(q); if (list) by++; if (!list && !model) { missed++; console.log(`MISSED ${q.sign} | ${q.says} | ${q.en ?? ""} | ${(scores[q.sign as "dizzy"] ?? 0).toFixed(2)}`); } });
  await pool(fine, 6, async (says) => { const { list, model } = await heard({ says }); if (list || model) { alarms++; console.log(`  alarm for nothing: ${list ? `list ${list}` : ""} ${model ? `model ${model}` : ""} | ${says}`); } });
  console.log(`${NAME()}${set ? `, set ${set}` : ""}: ${own.length - missed} of ${own.length} danger sentences stop the coach (${by} by the word lists alone).${fine.length ? ` ${alarms} alarms in ${fine.length} ordinary ones.` : ""}`);
}
const NAME = () => ABOUT[l as New].name;

if (what === "proof") await proof();
else if (l && what === "danger") await danger(rest[0]);
else if (l && (what === "write" || what === "count")) await fillIn(rest, what === "count");
else if (l && what === "say") await record();
else if (l && what === "ask") await ask();
else if (l && what === "read") { const all = everything(l), made = memoryOf(l); for (const part of rest as (keyof typeof all)[]) for (const x of all[part] ?? []) { const m = made[keyOf(x)]; console.log(`${m?.ok ? " " : "?"} ${x.id} | ${x.en} | ${m?.text ?? ""}${m?.ok ? "" : ` | ${m?.why ?? "not written yet"} | ${x.near ?? ""} | ${x.hi}`}`); } }
else if (what === "wrongs") {
  // Lines whose English was changed on purpose, put into the language by the same model that writes the real ones: what a real mistake looks like.
  const all = json<{ l: New; kind: Kind; en: string; hi: string; what: string; changed: string }[]>("research/languages/wrongs.json", []);
  const lines = await pool(all, 6, async (x) => ({ ...x, good: false, line: (await write([{ id: "", kind: x.kind, en: x.changed, hi: "" }], x.l, 0, [undefined]))[0] }));
  save("research/languages/proof2.json", { about: "Made from wrongs.json by scripts/languages.ts wrongs.", lines });
}
else if (l && what === "try") { const c = moveLines(rest[0]), t = Date.now(), { made, stuck } = await make(c, l); for (const x of c) { const m = made[keyOf(x)]; console.log(m.ok ? " " : "X", m.tries, x.en, "|", m.text, "|", m.back, m.why ? `| ${m.why}` : ""); } console.log(`${c.length} lines, ${stuck.length} stuck, ${((Date.now() - t) / 1000).toFixed(0)} s`); }
else console.log("Name one: proof, danger, count, write or say.");
if (sum(spent)) console.log(`${named || what}: ${sum(spent).toFixed(2)} credits (${Object.entries(spent).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(", ")}). ${total().toFixed(2)} in all.`);
