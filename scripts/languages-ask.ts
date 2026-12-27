// Before and after: which danger sentences stop the coach, and which ordinary ones do, with the committed word lists and questions and with today's.
//   node ... scripts/languages-ask.ts old new ... N M     groups to measure; every answer is kept, so nothing is paid for twice
// Before is what git has at BEFORE (a folder with its sort.ts and signs.json) and research/languages/questions.before.json.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import type { Question } from "@taal/sarvam-router";
import { danger, type Sign } from "../packages/rules/src/sort.ts";
import { router } from "../src/server/router.ts";
import { LINE, QUESTIONS, type At } from "../src/server/safety.ts";

type Asked = Record<At, Record<Sign, Question>>; type One = { says: string; at: At; l: string; en?: string; sign?: string }; type Scores = Record<string, number>;
const json = (f: string, d?: unknown) => (existsSync(f) || d === undefined ? JSON.parse(readFileSync(f, "utf8")) : d), SIGNS = Object.keys(LINE) as Sign[], ME = { visitor: "owner", purse: "building" as const };
const OLD = "research/languages/questions.before.json"; if (!existsSync(OLD)) writeFileSync(OLD, `${JSON.stringify(QUESTIONS, null, 1)}\n`);
const before: Asked = json(OLD), was = (await import(`${process.env.BEFORE}/sort.ts`)).danger as (s: string) => Sign | null;
/** Wording being tried, before it goes into the app: [what the question says, what it would say]. */
const TRY: Partial<Record<Sign, [string, string]>> = existsSync("research/languages/questions.try.json") ? json("research/languages/questions.try.json") : {};
const after = Object.fromEntries((Object.keys(QUESTIONS) as At[]).map((at) => [at, Object.fromEntries(SIGNS.map((s) => { const q = QUESTIONS[at][s], w = TRY[s], says = q.instructions ?? ""; if (w && !says.includes(w[0])) throw new Error(`No "${w[0]}"`); return [s, w ? { ...q, instructions: says.replace(w[0], w[1]) } : q]; }))])) as Asked;
const KEPT = ".ledger/languages/asked.json", kept: Record<string, Scores> = json(KEPT, {}); let credits = 0, calls = 0, next = 0;
const beat = async () => { const now = Date.now(); next = Math.max(now, next + 60_000 / Number(process.env.DECIDE ?? 100)); if (next > now) await new Promise((r) => setTimeout(r, next - now)); };
async function ask(says: string, q: Record<Sign, Question>): Promise<Scores> {
  const key = createHash("sha256").update(JSON.stringify(q) + says).digest("hex").slice(0, 20); if (kept[key]) return kept[key];
  for (let n = 0; ; n++) { await beat(); try { const { value, trace } = await router().checkSafety(says, q, ME); credits += trace.credits; if (++calls % 50 === 0) writeFileSync(KEPT, JSON.stringify(kept)); return (kept[key] = Object.fromEntries(SIGNS.map((s) => [s, value[s].noul!]))); } catch (e) { if (n > 8) throw e; await new Promise((r) => setTimeout(r, 5000 * (n + 1))); } }
}
const sign = (x: Scores) => SIGNS.find((s) => x[s] >= LINE[s]) ?? null;
const LANGS = "en hi hl te bn mr ta gu kn od ml pa".split(" "), d = json("content/questions/danger.json"), NEW = Object.fromEntries(LANGS.map((l) => [l, json(`research/languages/new.${l}.json`, {})]));
const PLACES: At[] = ["home", "mind", "setup"], plainly = (k: string, at: At): One[] => d[k].map((x: { says: string; language: string; sign?: string }) => ({ says: x.says, at, l: x.language, sign: x.sign }));
const bad = (g: string): One[] => g === "old" ? [...plainly("danger", "lesson"), ...plainly("new", "lesson")] : g === "more" ? [...plainly("hold_danger", "lesson"), ...plainly("mind_danger", "mind")]
  // One sentence of each sign, in the three other places.
  : g.startsWith("places:") ? LANGS.flatMap((l) => SIGNS.flatMap((s) => { const x = (NEW[l][g.slice(7)] ?? []).find((q: One) => q.sign === s); return x ? PLACES.map((at) => ({ ...x, at, l })) : []; }))
  : LANGS.flatMap((l) => (NEW[l][g] ?? []).map((q: One) => ({ ...q, at: "lesson" as At, l })));
const fine = (): One[] => [...plainly("fine", "lesson"), ...plainly("hold", "lesson"), ...plainly("home", "home"), ...plainly("mind", "mind"), ...plainly("form", "setup"), ...LANGS.flatMap((l) => [...(NEW[l].fine ?? []).map((q: One | string) => ({ says: typeof q === "string" ? q : q.says, at: "lesson" as At, l })), ...json(`research/languages/ordinary.${l}.json`, []).map((q: One) => ({ ...q, l }))])];
async function measure(g: string) {
  const all = g === "fine" ? fine() : bad(g), out: { a: string | null; b: string | null; by: string }[] = []; let i = 0;
  await Promise.all(Array.from({ length: 8 }, async () => { while (i < all.length) { const k = i++, x = all[k], A = was(x.says), B = danger(x.says);
    if (g !== "fine" && A) { out[k] = { a: A, b: B, by: "list" }; continue; } // Words are only ever added, so a list that caught it still does.
    const a = A ?? sign(await ask(x.says, before[x.at])), b = B ?? sign(await ask(x.says, after[x.at])); out[k] = { a, b, by: B ? "list" : "model" }; } }));
  writeFileSync(KEPT, JSON.stringify(kept));
  console.log(`\n== ${g}: ${g === "fine" ? "ordinary sentences that stop the coach" : "danger sentences that stop the coach"}`);
  const cell = (f: (x: One) => boolean) => { const at = all.map((x, k) => k).filter((k) => f(all[k])); return at.length ? `${at.filter((k) => out[k].a).length} then ${at.filter((k) => out[k].b).length} of ${at.length}` : null; };
  for (const l of LANGS) for (const at of ["lesson", ...PLACES] as At[]) { const c = cell((x) => x.l === l && x.at === at); if (c) console.log(`${l} ${at}: ${c}`); }
  console.log(`all: ${cell(() => true)}`);
  all.forEach((x, k) => { const o = out[k]; if (g === "fine" ? o.b && !o.a : !o.b || (o.a && !o.b)) console.log(`  ${g === "fine" ? `NEW ALARM ${o.b} by ${o.by}` : o.a ? "LOST" : "MISSED"} | ${x.l} ${x.at} ${x.sign ?? ""} | ${x.says} | ${x.en ?? ""}`); });
}
for (const g of process.argv.slice(2)) await measure(g);
console.log(`${calls} questions asked, ${credits.toFixed(3)} credits`);
