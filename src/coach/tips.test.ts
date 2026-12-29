import { readdirSync, readFileSync } from "node:fs";
import { readCard, readWords, speak, type Language } from "@taal/cards";
import { expect, it } from "vitest";
import plans from "../../content/sight/plan.json" with { type: "json" };
import watch from "../../content/words/new/watch.json" with { type: "json" };
import { LINES, lineOf, type Taught } from "./lines";
import { tipsOf } from "./tips";

const all = Object.keys(LINES) as Taught[], ids = Object.keys(plans), file = (id: string) => readFileSync(`content/moves/${id}`, "utf8");
const cardOf = (id: string, l: Language) => { const en = readCard(file(`${id}.yaml`), id); return speak(en, l, l === "en" ? null : readWords(file(`${id}.${l}.yaml`), en)); };
it("whatever the camera may say to change is recorded, in every language, so that it comes on the beat and with no signal", () => {
  for (const l of all) { const index = JSON.parse(readFileSync(`public/lines/${l}/index.json`, "utf8")) as Record<string, string>, there = new Set(readdirSync(`public/lines/${l}`)); let n = 0;
    for (const id of ids) for (const tip of tipsOf(cardOf(id, l), l)) { n++; expect(index[tip], `${l} ${id}: ${tip}`).toBeTruthy(); expect(there.has(index[tip]), `${l} ${id}`).toBe(true); }
    expect(n, l).toBe(14); }
});
it("the screen and the coach say the same of the jumping jack's arms", () => { for (const l of all) expect(lineOf("see_arms_half", l)).toBe((watch["watch.cue.arms_half"] as Record<string, string>)[l]); });
