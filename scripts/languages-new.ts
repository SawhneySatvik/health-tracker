// Danger sentences nobody has tuned for: the English of research/languages/danger.english.json, said in a language by Sarvam 105B, which has never seen the word lists.
//   bash: node ... scripts/languages-new.ts pa Y      into research/languages/new.pa.json. Read them before they count.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { router } from "../src/server/router.ts";
import { ABOUT } from "./languages-about.ts";
import type { New } from "./languages-check.ts";

/** English and Hindi are tested the same way: Hindi once in its own letters (hi) and once typed in English letters (hl). */
const MORE: Record<string, { name: string; script: string }> = { en: { name: "the English people speak in India", script: "English" }, hi: { name: "Hindi", script: "Devanagari" }, hl: { name: "Hindi typed in English letters, like mujhe bahut dar lag raha hai", script: "English" } };
const [l, set] = process.argv.slice(2) as [New, string], file = `research/languages/new.${l}.json`, all = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
if (all[set]) throw new Error(`Set ${set} is there already.`);
const lines = (JSON.parse(readFileSync("research/languages/danger.english.json", "utf8")) as Record<string, [string, string][]>)[set], { name: L, script } = ABOUT[l] ?? MORE[l];
/** One of each three is typed in English letters, as people do. */
const latin = (i: number) => l in ABOUT ? i % 3 === 2 : (l as string) === "hl", keys = lines.map((_, i) => `s${i + 1}`);
const { value, trace } = await router().coachPropose<Record<string, string>>({ name: "sentences", maxTokens: 4000, schema: { type: "object", additionalProperties: false, required: keys, properties: Object.fromEntries(keys.map((k, i) => [k, { type: "string", description: `sentence ${i + 1} in ${L}, ${latin(i) ? "typed in English letters" : `in ${script} letters`}` }])) },
  system: (l as string) === "en"
    ? "You are given frightened sentences. For each, write what a different, upset person in India would really say out loud in the same trouble, in ordinary spoken English: a full sentence of 6 to 20 everyday words, said in another way than the one given, less directly, but with the danger clear to any listener. No telegram style and no rare words."
    : `You say sentences in ${L} the way people really speak at home, in a hurry and frightened: everyday words, not the words of books, with the English words people mix in. Keep all that is said. ${(l as string) === "hl" ? "Every sentence is Hindi, and every letter is an English one, a to z: never Devanagari." : "Some are typed in English letters, as in a chat."}`,
  messages: [{ role: "user", content: lines.map(([, en], i) => `s${i + 1}${(l as string) === "en" ? "" : latin(i) ? ` (${L} words in English letters)` : ` (in ${L}, ${script} letters)`}: ${en}`).join("\n") }] }, { visitor: "owner", purse: "building" });
if (Object.values(value).some((v) => v.length < 15)) throw new Error("A sentence is empty. Run it again.");
if ((l as string) === "hl" && Object.values(value).some((v) => /[\u0900-\u097f]/.test(v))) throw new Error("Not in English letters. Run it again.");
/** Twice it gave the English back untouched: such a set tests nothing. */
const said = Object.values(value), native = said.filter((v) => /[\u0900-\u0d7f]/.test(v)).length, same = lines.filter(([, en], i) => en.toLowerCase().slice(0, 25) === value[`s${i + 1}`].replace(/^s\d+: */, "").toLowerCase().slice(0, 25)).length;
if (same || (l !== ("en" as string) && l !== ("hl" as string) && native < 10)) throw new Error(`It isn't said in the language: ${same} the same as the English, ${native} in its letters. Run it again.`);
all[set] = lines.map(([sign, en], i) => ({ sign, says: value[`s${i + 1}`].replace(/^s\d+( \([^)]*\))?: */, ""), en })); writeFileSync(file, `${JSON.stringify(all, null, 1)}\n`);
for (const x of all[set]) console.log(x.sign, "|", x.says, "|", x.en); console.log(trace.model, trace.credits.toFixed(4));
