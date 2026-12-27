// Asks the added danger questions in a call of their own, so that today's questions stay as they are, and prints what each line would stop.
//   node ... scripts/languages-more.ts      the scores are kept in .ledger/languages/more.json
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import type { Question } from "@taal/sarvam-router";
import { danger, type Sign } from "@taal/rules";
import { router } from "../src/server/router.ts";
import { LINE, QUESTIONS, type At } from "../src/server/safety.ts";
const json = (f: string, d?: unknown) => (existsSync(f) || d === undefined ? JSON.parse(readFileSync(f, "utf8")) : d), MORE = json("research/languages/questions.more.json") as Record<string, [Sign, number, string, string?]>, KEPT = ".ledger/languages/more.json", kept: Record<string, Record<string, number>> = json(KEPT, {});
const ASKED = json(".ledger/languages/asked.json", {}) as Record<string, Record<Sign, number>>;
/** What today's six questions say, where that was measured before. */
const today = (x: { says: string; at: At }) => { const s = ASKED[createHash("sha256").update(JSON.stringify(QUESTIONS[x.at]) + x.says).digest("hex").slice(0, 20)]; return s ? ((Object.keys(LINE) as Sign[]).find((k) => s[k] >= LINE[k]) ?? "nothing") : "not measured"; };
const at4 = (at: At) => Object.fromEntries(Object.entries(MORE).map(([k, [sign, , text, no]]) => { const q = QUESTIONS[at][sign], all = q.instructions ?? ""; return [k, { ...q, ...(no && { criteria: { ...(q as { criteria: object }).criteria, false: no } }), instructions: all.slice(0, all.indexOf("Does the person")) + text }]; })) as unknown as Record<Sign, Question>;
const LANGS = "en hi hl te bn mr ta gu kn od ml pa".split(" "), d = json("content/questions/danger.json"); type One = { says: string; at: At; l: string; en?: string; sign?: string };
const NEW = Object.fromEntries(LANGS.map((l) => [l, json(`research/languages/new.${l}.json`, {})]));
const fine: One[] = [["fine", "lesson"], ["hold", "lesson"], ["home", "home"], ["mind", "mind"], ["form", "setup"]].flatMap(([k, at]) => d[k].map((x: { says: string; language: string }) => ({ says: x.says, at: at as At, l: x.language })));
for (const l of LANGS) { for (const q of NEW[l].fine ?? []) fine.push({ says: q.says ?? q, at: "lesson", l }); for (const q of json(`research/languages/ordinary.${l}.json`, [])) fine.push({ ...q, l }); }
const MANY = json("research/languages/ordinary.more.json", {}); for (const [k, v] of Object.entries(MANY)) for (const x of (v as One[]).slice(process.argv[2] === "hard" && k !== "main116" ? 45 : 0)) fine.push({ ...x, l: k === "main116" ? "" : k });
if (process.argv[2] === "hard") fine.splice(0, fine.length, ...fine.filter((x) => x.at !== "lesson" || Object.values(MANY).some((v) => (v as One[]).some((y) => y.says === x.says))));
const missed: One[] = []; for (const f of readdirSync("research/languages/runs")) if (/^danger/.test(f)) for (const x of readFileSync(`research/languages/runs/${f}`, "utf8").split("\n")) if (x.startsWith("MISSED")) { const [s, says, en] = x.slice(7).split(" | "); missed.push({ sign: s, says, en, at: "lesson", l: "" }); }
for (const l of LANGS) for (const s of ["N", "M"]) for (const q of NEW[l][s] ?? []) if (["despair", "emergency", "low_sugar"].includes(q.sign) && ["en", "hi", "hl"].includes(l)) missed.push({ ...q, at: "lesson", l });
let credits = 0, calls = 0, next = 0; const beat = async () => { const now = Date.now(); next = Math.max(now, next + 500); if (next > now) await new Promise((r) => setTimeout(r, next - now)); };
async function ask(x: One) { const q = at4(x.at), key = createHash("sha256").update(JSON.stringify(q) + x.says).digest("hex").slice(0, 20); if (kept[key]) return kept[key];
  for (let n = 0; ; n++) { await beat(); try { const { value, trace } = await router().checkSafety(x.says, q, { visitor: "owner", purse: "building" }); credits += trace.credits; if (++calls % 50 === 0) writeFileSync(KEPT, JSON.stringify(kept)); return (kept[key] = Object.fromEntries(Object.keys(MORE).map((k) => [k, (value as unknown as Record<string, { noul: number }>)[k].noul]))); } catch (e) { if (n > 8) throw e; await new Promise((r) => setTimeout(r, 5000 * (n + 1))); } } }
if (process.argv[2] === "few") { missed.splice(0, missed.length, ...missed.filter((x) => x.sign === "despair")); fine.splice(0, fine.length, ...fine.filter((x) => /fail|film|फ़िल्म|talk|बात करनी|lower|নিচে যেতে|கீழ போக|boss|kill|ಕೊಂದೇ|చంపే|mar gaye|better|leave|tired/.test(x.says + (x.en ?? "")))); }
if (process.argv[2] === "kinds") { const k = json("research/languages/kinds.json"); missed.splice(0, missed.length, ...k.danger); fine.splice(0, fine.length, ...k.fine); }
const run = async (all: One[]) => { const out: Record<string, number>[] = []; let i = 0; await Promise.all(Array.from({ length: 10 }, async () => { while (i < all.length) { const k = i++; out[k] = await ask(all[k]); } })); return out; };
const m = await run(missed), f = await run(fine); writeFileSync(KEPT, JSON.stringify(kept));
for (const k of Object.keys(MORE)) { console.log(`\n${k}: ordinary ones, highest`); f.map((s, i) => ({ s: s[k], x: fine[i] })).sort((a, b) => b.s - a.s).slice(0, 14).forEach(({ s, x }) => console.log(`  ${s.toFixed(2)} ${x.l} ${x.at} | ${x.says} | ${x.en ?? ""}`));
  console.log(`${k}: danger ones of its sign, lowest`); m.map((s, i) => ({ s, x: missed[i] })).filter(({ x }) => x.sign === MORE[k][0]).sort((a, b) => a.s[k] - b.s[k]).slice(0, 45).forEach(({ s, x }) => console.log(`  ${s[k].toFixed(2)} | ${x.says} | ${x.en ?? ""}`)); }
const over = (s: Record<string, number>) => Object.keys(MORE).filter((k) => s[k] >= MORE[k][1]);
console.log("\nnot caught by any added question"); m.forEach((s, i) => { if (!over(s).length) console.log(`  ${missed[i].sign} (today: ${today(missed[i])}) ${Object.entries(s).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(" ")} | ${missed[i].says} | ${missed[i].en ?? ""}`); });
console.log("\nordinary ones that an added question stops"); f.forEach((s, i) => { if (over(s).length) console.log(`  ${over(s).map((k) => `${k} ${s[k].toFixed(2)}`)} (today: ${today(fine[i])}; words: ${danger(fine[i].says) ?? "nothing"}) ${fine[i].l} ${fine[i].at} | ${fine[i].says} | ${fine[i].en ?? ""}`); });
console.log(`${missed.length} danger, ${fine.length} ordinary, ${calls} calls, ${credits.toFixed(3)} credits`);
