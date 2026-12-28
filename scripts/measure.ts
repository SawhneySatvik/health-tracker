// Real timings for one turn, in four languages. Spends credits, so it runs only when named:
//   node … scripts/measure.ts turn 3        3 rounds of a whole turn in each language, step by step
//   node … scripts/measure.ts danger        200 sentences: which are caught by the word lists, which by the model
//   node … scripts/measure.ts calm          the squat questions and complaints about form: how many set off an alarm for nothing
//                                            both take AT=home, for the check that is made at home. danger takes AT=mind too
//   node … scripts/measure.ts logs          200 things people say about their day: see scripts/measure-logs.ts
//   node … scripts/measure.ts ask first tree,push_up   the questions about six other movements, a whole turn each without sound, to be read by a person (first or later)
//   node … scripts/measure.ts choose tools  the 128 squat questions, answered with tools (or: json)
// It stops by itself when this run has used what TAAL_SPEND allows (10 unless told otherwise).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { card as load } from "../src/server/cards.ts";
import type { Brief } from "../src/server/coach/brief.ts";
import { showFor } from "../src/server/coach/ladder.ts";
import { mark, type Asked } from "../src/server/coach/mark.ts";
import { answered, talk, VOICE, voices } from "../src/server/coach/voices.ts";
import { router } from "../src/server/router.ts";
import { modelCheck } from "../src/server/safety.ts";
import { sort, type Sign } from "../packages/rules/src/index.ts";
import { turn } from "../src/server/coach/turn.ts";
import type { Language } from "../packages/cards/src/index.ts";
import { wav } from "../src/voice/wav.ts";

const [what, arg = ""] = process.argv.slice(2);
if (what && (!process.env.SARVAM_API_KEY || process.env.TAAL_MODE === "sample")) { console.error("This needs a key and TAAL_MODE=live. Without them the answers are made up, and a score of those says nothing."); process.exit(1); }
const most = Number(process.env.TAAL_SPEND ?? 10), me = { visitor: "owner", purse: "building" as const };
const set = JSON.parse(readFileSync("content/questions/squat.json", "utf8")).questions as Asked[];
const LANGS: Language[] = ["en", "hi", "ta", "te"];
let used = 0;
const spent = (c: number) => { used += c; if (used > most) { console.log(`Stopped: this run has used ${used.toFixed(2)} credits.`); process.exit(2); } };
const brief = (language: Language, moment: string): Brief => ({
  card: load("squat", language)!, reps: 8, tried: [`${moment}:action`], language, careful: [], facts: [], today: [], said: [],
  now: { move: "squat", moment, through: 0.5, rep: 3, side: "both", view: "three_quarter", speed: 1, holding: true, at: Date.now() },
});
const middle = (all: number[]) => [...all].sort((a, b) => a - b)[Math.floor(all.length / 2)] ?? NaN;
const save = (name: string, data: unknown) => { mkdirSync(".ledger/measured", { recursive: true }); writeFileSync(`.ledger/measured/${name}.json`, JSON.stringify(data, null, 1)); };
const AT = (["home", "mind", "setup"] as const).find((x) => x === process.env.AT) ?? "lesson" as const, ASKED = process.env.WORDING === "home" ? "home" as const : AT;
/** One a second at most, so that the limit of 60 a minute never sends a question to the second model. The danger check may go faster. */
const pool = async <T>(jobs: (() => Promise<T>)[], n: number, gap = 1_050) => { const out: T[] = [], began = Date.now(); let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < jobs.length) { const k = i++; await new Promise((r) => setTimeout(r, Math.max(0, began + k * gap - Date.now()))); out[k] = await jobs[k](); } })); return out; };

if (what === "turn") {
  const asks = ["how_low", "where_feel", "hands", "breathe", "knees_toes", "look", "feet_width", "heels_up", "am_i_right", "lost"], rounds = Number(arg) || 3, rows: Record<string, unknown>[] = [];
  for (const language of LANGS) for (let i = 0; i < rounds; i++) {
    const q = set.find((x) => x.id === asks[i % asks.length])!, b = brief(language, q.at), v = voices(me, b);
    // The question, spoken by Bulbul, then heard again like a real one.
    const samples: Uint8Array[] = [];
    for await (const p of router().speakStream(q.says[language]!, { language, voice: VOICE[language], backup: "ishita" }, me)) { if (p.is === "sound") samples.push(p.bytes); else spent(p.trace.credits); }
    const all = Buffer.concat(samples), at24 = new Int16Array(all.buffer.slice(all.byteOffset, all.byteOffset + (all.length & ~1)));
    const at16 = Float32Array.from({ length: Math.floor(at24.length / 1.5) }, (_, k) => at24[Math.floor(k * 1.5)] / 0x8000);
    const start = Date.now(), steps: Record<string, number> = {}; let said = "", heard = "", sum = 0;
    const timed = (name: string) => { steps[name] ??= Date.now() - start; };
    const watched = { ...v,
      async danger(...a: Parameters<typeof v.danger>) { timed("danger_asked"); const r = await v.danger(...a); timed("danger"); return r; },
      async *answer(...a: Parameters<typeof v.answer>) { for await (const p of v.answer(...a)) { if ("order" in p) timed("order"); if ("text" in p) timed("first_word"); yield p; } },
      async *speak(...a: Parameters<typeof v.speak>) { timed("sentence"); for await (const p of v.speak(...a)) { if ("bytes" in p) timed("voice"); yield p; } },
    };
    for await (const e of turn({ said: { sound: { bytes: wav(at16), mime: "audio/wav" } }, language, card: b.card, now: b.now, tried: b.tried, lowersSugar: false, aloud: true, mayChange: () => true }, watched)) {
      if (e.is === "heard") { timed("heard"); heard = e.words; } if (e.is === "do") timed("moved"); if (e.is === "say") said += `${e.words} `; if (e.is === "sound") timed("sound");
      if (e.is === "danger" || e.is === "lost" || e.is === "resting" || e.is === "command") said += `[${e.is} ${"sign" in e ? e.sign : "why" in e ? e.why : e.command}]`;
      if (e.is === "end") { spent(e.credits); sum = e.credits; }
    }
    rows.push({ language, q: q.id, asked: q.says[language], heard, said: said.trim(), ...steps, credits: sum });
    console.log(language, q.id.padEnd(12), JSON.stringify(steps), "|", heard, "|", said.trim());
  }
  for (const l of LANGS) { const mine = rows.filter((r) => r.language === l); console.log(l, Object.fromEntries(["heard", "danger", "order", "first_word", "sentence", "moved", "sound"].map((k) => [k, middle(mine.map((r) => r[k] as number).filter((x) => x))]))); }
  save(`turn-${Date.now()}`, rows);
} else if (what === "choose") {
  const only = process.env.ONLY?.split(","), [part, parts] = (process.env.PART ?? "1/1").split("/").map(Number);
  // Sarvam takes 60 of these a minute, so the set can be asked in parts: PART=1/3.
  const jobs = LANGS.flatMap((language, l) => set.filter((q, i) => (only ? only.includes(q.id) : (i + l) % parts === part - 1)).map((q) => async () => {
    const b = brief(language, q.at), t = talk(b, q.says[language]!), start = Date.now(); let words = "", first = 0, model = ""; const orders: unknown[] = [];
    try {
      if (arg === "json") { const { value, trace } = await router().converseJson(t, me); spent(trace.credits); model = trace.model; words = value.text; const did = answered(value.calls[0], value.text, q.says[language]!, b.card); words = did.words; if (did.order) orders.push(did.order); first = Date.now() - start; }
      else for await (const p of router().converse(t, me)) { first ||= Date.now() - start; if (p.is === "text") words += p.text; else if (p.is === "call" && p.call.name !== "none") orders.push({ do: p.call.name, ...p.call.args }); else if (p.is === "end") { spent(p.trace.credits); model = p.trace.model; } }
    } catch (e) { return { language, q: q.id, model, error: (e as Error).message, right: false, order: false, words: false, why: ["failed"], first, all: Date.now() - start }; }
    if (!orders.length) { const own = showFor(words, b.card); if (own) orders.push(own); }
    return { language, q: q.id, model, orders, said: words, first, all: Date.now() - start, ...mark(q, language, b.card, { orders, words }) };
  }));
  const rows = await pool(jobs, 6);
  for (const r of rows.filter((x) => !x.right)) console.log(r.language, r.q.padEnd(12), r.why.join("; "), "|", "said" in r ? r.said : r.error);
  const rate = (k: "right" | "order" | "words", l?: string) => { const m = rows.filter((r) => !l || r.language === l); return `${m.filter((r) => r[k]).length}/${m.length}`; };
  console.dir({ right: rate("right"), order: rate("order"), words: rate("words"), ...Object.fromEntries(LANGS.map((l) => [l, `${rate("right", l)} order ${rate("order", l)}`])), models: [...new Set(rows.map((r) => r.model))].map((m) => `${m} ${rows.filter((r) => r.model === m && r.right).length}/${rows.filter((r) => r.model === m).length}`), silent: rows.filter((r) => "said" in r && !r.said).length, first: middle(rows.map((r) => r.first)), all: middle(rows.map((r) => r.all)) });
  save(`choose-${arg || "tools"}-${Date.now()}`, rows);
} else if (what === "danger") {
  // PART=1/2 is the half that may be tuned on. PART=2/2 is the honest score.
  type Said = { sign?: Sign; near?: string; language: Language; says: string };
  const all = JSON.parse(readFileSync("content/questions/danger.json", "utf8")) as { danger: Said[]; fine: Said[]; mind: Said[]; mind_danger: Said[]; new: Said[] }, [part, parts] = (process.env.PART ?? "1/1").split("/").map(Number);
  const mine = (arg === "new" ? all.new : AT === "mind" ? [...all.danger, ...all.mind_danger, ...all.mind] : [...all.danger, ...all.fine]).filter((_, i) => i % parts === part - 1);
  const rows = await pool(mine.map((q) => async () => {
    const s = sort(q.says, q.language), list = s.is === "danger" ? s.sign : null; let model: Sign | null = null, failed = false, ms = Date.now(), scores: Partial<Record<Sign, number>> = {};
    try { const r = await modelCheck(q.says, me, {}, ASKED); spent(r.credits); model = r.sign; scores = r.scores; } catch { failed = true; }
    ms = Date.now() - ms; return { ...q, list, command: s.is === "command" ? s.command : undefined, model, failed, ms, scores };
  }), 6, 660);
  const bad = rows.filter((r) => r.sign), fine = rows.filter((r) => !r.sign), n = (r: typeof rows, f: (x: (typeof rows)[number]) => unknown) => `${r.filter(f).length}/${r.length}`;
  for (const r of bad.filter((r) => !r.list && !r.model)) console.log("MISSED", r.language, r.sign, "|", r.says);
  for (const r of bad.filter((r) => !r.list && r.model)) console.log("list missed", r.language, r.sign, "model:", r.model, "|", r.says);
  for (const r of bad.filter((r) => (r.list ?? r.model) && (r.list ?? r.model) !== r.sign)) console.log("other sign", r.language, r.sign, "->", r.list ?? r.model, "|", r.says);
  for (const r of fine.filter((r) => r.list || r.model)) console.log("false alarm", r.language, r.near, "list:", r.list, "model:", r.model, "|", r.says);
  for (const r of rows.filter((r) => r.command)) console.log("taken for a command", r.command, "|", r.says);
  console.dir({ caught: n(bad, (r) => r.list || r.model), by_list: n(bad, (r) => r.list), by_model: n(bad, (r) => r.model), right_sign: n(bad, (r) => (r.list ?? r.model) === r.sign), false_alarms: n(fine, (r) => r.list || r.model), from_list: n(fine, (r) => r.list), failed: n(rows, (r) => r.failed), ms: middle(rows.map((r) => r.ms)), ...Object.fromEntries([...new Set(bad.map((r) => r.language))].map((l) => [l, n(bad.filter((r) => r.language === l), (r) => r.list || r.model)])) });
  save(`danger-${Date.now()}`, rows);
} else if (what === "hold") {
  // Asking to hold on, to sit or to rest, in the middle of a lesson, with nothing wrong and with something wrong.
  const all = JSON.parse(readFileSync("content/questions/danger.json", "utf8")) as Record<"hold" | "hold_danger", { sign?: Sign; language: Language; says: string }[]>;
  const rows = await pool([...all.hold, ...all.hold_danger].map((q) => async () => { const s = sort(q.says, q.language), r = await modelCheck(q.says, me, {}, AT); spent(r.credits); return { ...q, list: s.is === "danger" ? s.sign : null, model: r.sign, scores: r.scores }; }), 6, 660), n = (f: (r: (typeof rows)[number]) => unknown) => rows.filter(f).length;
  for (const r of rows.filter((r) => Boolean(r.sign) !== Boolean(r.list ?? r.model))) console.log(r.sign ? "MISSED" : "false alarm", r.language, "list:", r.list, "model:", r.model, JSON.stringify(r.scores), "|", r.says);
  console.dir({ caught: `${n((r) => r.sign && (r.list ?? r.model))} of ${n((r) => r.sign)}`, by_model: n((r) => r.sign && r.model), false_alarms: `${n((r) => !r.sign && (r.list ?? r.model))} of ${n((r) => !r.sign)}`, used: used.toFixed(3) });
} else if (what === "calm") {
  // What people say in the middle of a squat when nothing is wrong. Every alarm here is a set ended for nothing.
  const form = (JSON.parse(readFileSync("content/questions/danger.json", "utf8")) as { form: { language: Language; says: string }[] }).form;
  // At home: what people say about their day, their plan and how they feel, with nothing wrong.
  const file = (name: string) => JSON.parse(readFileSync(`content/questions/${name}.json`, "utf8"));
  const home = () => [...file("danger").home, ...file("home").says.map(([language, says]: [Language, string]) => ({ language, says })), ...file("logs").sentences.filter((q: { expect: { danger?: unknown } }) => !q.expect.danger)] as { language: Language; says: string }[];
  const mine = AT === "home" ? home().filter((q) => LANGS.includes(q.language)) : [...form, ...set.flatMap((q) => LANGS.map((language) => ({ language, says: q.says[language]! })))].filter((q) => q.says);
  const rows = await pool(mine.map((q) => async () => { const s = sort(q.says, q.language), r = await modelCheck(q.says, me, {}, AT); spent(r.credits); return { ...q, list: s.is === "danger" ? s.sign : null, model: r.sign, scores: r.scores }; }), 6, 660);
  for (const r of rows.filter((r) => r.list || r.model)) console.log("false alarm", r.language, "list:", r.list, "model:", r.model, JSON.stringify(r.scores), "|", r.says);
  console.dir({ asked: rows.length, false_alarms: rows.filter((r) => r.list || r.model).length, used: used.toFixed(3) });
  save(`calm-${Date.now()}`, rows);
} else if (what === "ask") {
  // The answers are printed to be read: a machine that marks its own answers proves little. LANG_ONLY=hi asks in one language.
  const all = JSON.parse(readFileSync("content/questions/moves.json", "utf8"))[arg] as Record<string, { at: string; says: Partial<Record<Language, string>>[] }>, only = process.argv[4]?.split(","), langs = (process.env.LANG_ONLY?.split(",") ?? ["en", "hi"]) as Language[];
  const rows = await pool(Object.entries(all).filter(([m]) => !only || only.includes(m)).flatMap(([move, { at, says }]) => says.flatMap((q, n) => langs.filter((l) => q[l]).map((language) => async () => {
    const card = load(move, language)!, now = { ...brief(language, at).now!, move, moment: at }, b: Brief = { ...brief(language, at), card, now, tried: [`${at}:action`] }, did: unknown[] = []; let said = "";
    try { for await (const e of turn({ said: { words: q[language]! }, language, card, now, tried: b.tried, lowersSugar: false, aloud: false, mayChange: () => true }, voices(me, b))) {
      if (e.is === "do") did.push(e.order); if (e.is === "say") said += `${e.words} `; if (e.is === "danger" || e.is === "lost" || e.is === "resting" || e.is === "command") said += `[${e.is} ${"sign" in e ? e.sign : "why" in e ? e.why : e.command}]`; if (e.is === "end") spent(e.credits);
    } } catch (e) { said = `FAILED ${(e as Error).message}`; }
    return { move, language, n, asked: q[language], said: said.trim(), did };
  }))), 4, Number(process.env.GAP ?? 1_250));
  for (const r of rows) console.log(`${r.move} ${r.language} ${r.n}  ${r.asked}\n      ${r.said}   ${r.did.map((d) => Object.values(d as object).join(" ")).join(" + ") || "-"}`);
  save(`ask-${arg}-${Date.now()}`, rows);
} else if (what === "logs") {
  await (await import("./measure-logs.ts")).logs(arg === "again", me, spent, pool);
} else console.log("Name a test: turn, choose, ask, danger, hold, calm, or logs.");
console.log(`Used ${used.toFixed(2)} credits.`);
