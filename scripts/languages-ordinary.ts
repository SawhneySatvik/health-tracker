// The ordinary sentences of home, mind and setup, said in a language by Sarvam 105B, so that false stops are measured there too.
//   node ... scripts/languages-ordinary.ts gu      into research/languages/ordinary.gu.json
import { readFileSync, writeFileSync } from "node:fs";
import { router } from "../src/server/router.ts";
import { ABOUT } from "./languages-about.ts";
import type { New } from "./languages-check.ts";
for (const l of process.argv.slice(2) as New[]) {
  const d = JSON.parse(readFileSync("content/questions/danger.json", "utf8")), { name: L, script } = ABOUT[l];
  const all = ([["home", "home"], ["mind", "mind"], ["form", "setup"]] as const).flatMap(([k, at]) => d[k].filter((x: { language: string }) => x.language === "en").map((x: { says: string }) => ({ at, en: x.says }))), keys = all.map((_, i) => `s${i + 1}`);
  const { value } = await router().coachPropose<Record<string, string>>({ name: "sentences", maxTokens: 5000, schema: { type: "object", additionalProperties: false, required: keys, properties: Object.fromEntries(keys.map((k) => [k, { type: "string", description: `in ${L}, in ${script} letters` }])) },
    system: `You say sentences in ${L} the way people really speak at home, in everyday words, with the English words people mix in. Keep exactly what is said, no stronger and no weaker.`, messages: [{ role: "user", content: all.map((x, i) => `s${i + 1}: ${x.en}`).join("\n") }] }, { visitor: "owner", purse: "building" });
  writeFileSync(`research/languages/ordinary.${l}.json`, `${JSON.stringify(all.map((x, i) => ({ ...x, says: value[`s${i + 1}`] })), null, 1)}\n`); console.log(l, all.length, value.s1);
}
