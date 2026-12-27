// Scores a few sentences on several wordings, twice each. Changes nothing.   node ... scripts/languages-try.ts wordings.json
import { readFileSync } from "node:fs";
import type { Question } from "@taal/sarvam-router";
import { router } from "../src/server/router.ts";
import { LINE, QUESTIONS, type At } from "../src/server/safety.ts";
import type { Sign } from "@taal/rules";
const { wordings, lines } = JSON.parse(readFileSync(process.argv[2], "utf8")) as { wordings: Record<string, Partial<Record<Sign, [string, string]>>>; lines: [At, Sign, string][] }, SIGNS = Object.keys(LINE) as Sign[];
let credits = 0;
for (const [at, sign, says] of lines) { const row: string[] = [];
  for (const [name, w] of Object.entries(wordings)) for (const _ of [1]) {
    const q = Object.fromEntries(SIGNS.map((s) => { const [a, b] = w[s] ?? ["", ""]; return [s, { ...QUESTIONS[at][s], instructions: (QUESTIONS[at][s].instructions ?? "").replace(a, b) }]; })) as Record<Sign, Question>;
    for (let n = 0; n < 9; n++) try { const { value, trace } = await router().checkSafety(says, q, { visitor: "owner", purse: "building" }); credits += trace.credits; row.push(`${name} ${value[sign].noul!.toFixed(2)}${SIGNS.some((s) => value[s].noul! >= LINE[s]) ? "!" : ""}`); break; } catch { await new Promise((r) => setTimeout(r, 4000)); } }
  console.log(`${sign} (${LINE[sign]}) ${at} | ${says.slice(0, 70)} | ${row.join(", ")}`); }
console.log(credits.toFixed(3));
