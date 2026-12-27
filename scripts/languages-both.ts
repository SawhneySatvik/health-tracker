// The danger check as it ships: word lists, then both calls and found() from safety.ts, beside two committed versions (their words, and the six questions alone).
//   node ... scripts/languages-both.ts old G places:G ...     every answer is kept, so nothing is paid for twice
// BEFORE and BEFORE2 are folders with the sort.ts and signs.json of those commits.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import type { Question } from "@taal/sarvam-router";
import { danger, SIGNS, type Sign } from "../packages/rules/src/sort.ts";
import { router } from "../src/server/router.ts";
import { found, LINE, MORE, QUESTIONS, type At } from "../src/server/safety.ts";

type One = { says: string; at: At; l: string; en?: string; sign?: string }; type Scores = Record<string, number>;
const json = (f: string, d?: unknown) => (existsSync(f) || d === undefined ? JSON.parse(readFileSync(f, "utf8")) : d);
const words = async (d: string) => (await import(`${d}/sort.ts`)).danger as (s: string) => Sign | null, was = await words(process.env.BEFORE!), was2 = await words(process.env.BEFORE2!);
const FILES = { six: ".ledger/languages/asked.json", more: ".ledger/languages/more.json" }, kept = { six: json(FILES.six, {}), more: json(FILES.more, {}) } as Record<"six" | "more", Record<string, Scores>>; let credits = 0, calls = 0, next = 0;
const save = () => { for (const k of ["six", "more"] as const) writeFileSync(FILES[k], JSON.stringify(kept[k])); };
const beat = async () => { const now = Date.now(); next = Math.max(now, next + 60_000 / Number(process.env.DECIDE ?? 85)); if (next > now) await new Promise((r) => setTimeout(r, next - now)); };
async function ask(which: "six" | "more", says: string, q: Record<string, Question>): Promise<Scores> {
  const key = createHash("sha256").update(JSON.stringify(q) + says).digest("hex").slice(0, 20); if (kept[which][key]) return kept[which][key];
  for (let n = 0; ; n++) { await beat(); try { const { value, trace } = await router().checkSafety(says, q, { visitor: "owner", purse: "building" }); credits += trace.credits; if (++calls % 50 === 0) save();
    return (kept[which][key] = Object.fromEntries(Object.keys(q).map((s) => { const p = (value as unknown as Record<string, { noul: number }>)[s]?.noul; if (typeof p !== "number") throw new Error(`No number for ${s}`); return [s, p]; }))); } catch (e) { if (n > 8) throw e; await new Promise((r) => setTimeout(r, 5000 * (n + 1))); } }
}
const LANGS = "en hi hl te bn mr ta gu kn od ml pa".split(" "), PLACES: At[] = ["home", "mind", "setup"], d = json("content/questions/danger.json"), NEW = Object.fromEntries(LANGS.map((l) => [l, json(`research/languages/new.${l}.json`, {})]));
const plainly = (k: string, at: At): One[] => d[k].map((x: { says: string; language: string; sign?: string }) => ({ says: x.says, at, l: x.language, sign: x.sign }));
const group = (g: string): One[] => g === "old" ? [...plainly("danger", "lesson"), ...plainly("new", "lesson"), ...plainly("hold_danger", "lesson"), ...plainly("mind_danger", "mind")]
  : g.startsWith("places:") ? LANGS.flatMap((l) => SIGNS.flatMap((s) => { const x = (NEW[l][g.slice(7)] ?? []).find((q: One) => q.sign === s); return x ? PLACES.map((at) => ({ ...x, at, l })) : []; }))
  : LANGS.flatMap((l) => (NEW[l][g] ?? []).map((q: One) => ({ ...q, at: "lesson" as At, l })));
const alone = (s: Scores) => SIGNS.find((k) => s[k] >= LINE[k]) ?? null;
for (const g of process.argv.slice(2)) {
  const all = group(g), out: { a: Sign | null; b: Sign | null; c: Sign | null; by: string; why: string }[] = []; let i = 0;
  await Promise.all(Array.from({ length: 10 }, async () => { while (i < all.length) { const k = i++, x = all[k], [A, B, C] = [was(x.says), was2(x.says), danger(x.says)];
    if (A) { out[k] = { a: A, b: B, c: C, by: "words", why: "" }; continue; }
    const [six, more] = await Promise.all([ask("six", x.says, QUESTIONS[x.at]), ask("more", x.says, MORE[x.at])]), m = alone(six), c = found(x.says, x.at, six as Record<Sign, number>, more);
    out[k] = { a: m, b: B ?? m, c: C ?? c, by: C ? "words" : m ? "six" : "added", why: Object.entries({ ...six, ...more }).sort((p, q) => q[1] - p[1]).slice(0, 4).map(([n, v]) => `${n} ${v.toFixed(2)}`).join(", ") }; } }));
  save(); console.log(`\n== ${g}: danger sentences that stop the coach, at 0c14978 / 7f7cfa3 / now`);
  const cell = (f: (x: One) => boolean) => { const at = all.map((_, k) => k).filter((k) => f(all[k])); return at.length ? `${(["a", "b", "c"] as const).map((v) => at.filter((k) => out[k][v]).length).join(" / ")} of ${at.length}` : null; };
  for (const l of LANGS) for (const at of ["lesson", ...PLACES] as At[]) { const c = cell((x) => x.l === l && x.at === at); if (c) console.log(`${l} ${at}: ${c}`); }
  for (const s of SIGNS) { const c = cell((x) => x.sign === s); if (c) console.log(`sign ${s}: ${c}`); }
  console.log(`all: ${cell(() => true)}; caught now by words ${out.filter((o) => o.c && o.by === "words").length}, the six ${out.filter((o) => o.c && o.by === "six").length}, only the added call ${out.filter((o) => o.c && o.by === "added").length}`);
  all.forEach((x, k) => { const o = out[k]; if (!o.c) console.log(`  ${o.a || o.b ? "LOST" : "MISSED"} | ${x.l} ${x.at} ${x.sign ?? ""} | ${x.says} | ${x.en ?? ""} | ${o.why}`); });
}
save(); console.log(`${calls} calls, ${credits.toFixed(3)} credits`);
