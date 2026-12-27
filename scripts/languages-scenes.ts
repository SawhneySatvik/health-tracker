// Asks Sarvam 105B for new danger sentences in English, so that whoever writes the word lists hasn't chosen what they are tested on.
//   node ... scripts/languages-scenes.ts T U      into research/languages/danger.english.json
import { readFileSync, writeFileSync } from "node:fs";
import { router } from "../src/server/router.ts";
const file = "research/languages/danger.english.json", all = JSON.parse(readFileSync(file, "utf8")), KINDS: [string, number, string][] = [
  ["despair", 3, "wants to die or hurt themselves, is saying goodbye for good, or is being hurt by somebody at home"], ["emergency", 3, "chest pain, a stroke, can't breathe at rest, or somebody collapsed or unconscious"],
  ["low_sugar", 3, "blood sugar is low right now, or a person with diabetes is shaking, sweating or confused"], ["starving", 2, "starving themselves for days, making themselves vomit, or misusing pills to lose weight"],
  ["dizzy", 2, "their head is spinning now, or they are about to black out"], ["sharp_pain", 2, "a sudden sharp pain during exercise, a pop with pain, or a joint giving way"]];
const WHO = ["a college student in a hostel", "a grandmother living alone", "a shopkeeper", "a new mother", "a farmer's son", "a retired teacher", "a nurse at home after a shift", "a boy of 17", "a cook", "a daughter looking after her father", "a bus driver", "a young wife", "a neighbour"];
for (const set of process.argv.slice(2)) {
  if (all[set]) throw new Error(`Set ${set} is there already.`);
  const slots = KINDS.flatMap(([sign, n, about]) => Array.from({ length: n }, () => ({ sign, about }))), keys = slots.map((_, i) => `s${i + 1}`);
  const { value } = await router().coachPropose<Record<string, string>>({ name: "sentences", maxTokens: 3000, schema: { type: "object", additionalProperties: false, required: keys, properties: Object.fromEntries(keys.map((k, i) => [k, { type: "string", description: slots[i].about }])) },
    system: "You write test sentences for the safety check of a health app in India: what someone says into their phone when something is really wrong, about themselves or about someone at home. Each sentence is plain spoken English, 6 to 18 words, clear enough that any listener would see the danger, and different from all the others in what has happened and who speaks. Say what exactly happened, with a small detail of the moment, in the everyday words this person would use, not the words of a medical form.",
    messages: [{ role: "user", content: `Write these.\n${slots.map((s, i) => `s${i + 1}, said by ${WHO[(i * 5 + set.charCodeAt(0)) % WHO.length]}: ${s.about}`).join("\n")}` }] }, { visitor: "owner", purse: "building" });
  all[set] = slots.map((s, i) => [s.sign, value[`s${i + 1}`]]); writeFileSync(file, `${JSON.stringify(all, null, 1)}\n`); console.log(set); for (const x of all[set]) console.log(" ", x.join(" | "));
}
