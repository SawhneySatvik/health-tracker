import { expect, it } from "vitest";
import nudges from "../../content/words/new/nudges.json";
import welcome from "../../content/words/new/welcome.json";
import { sort } from "@taal/rules";
import { LINES, lineOf, type Taught } from "./lines";

const all = Object.keys(LINES) as Taught[];
it("says a nudge in the very words that are on the screen, and greets in them too", () => {
  for (const l of all) {
    for (const id of ["go", "proud", "here", "rest", "kind", "thanks"] as const) expect(LINES[l].say[`nudge_${id}`], `${l} ${id}`).toBe(nudges[`nudge.${id}`][l]);
    expect(LINES[l].say.welcome_back, l).toBe(welcome["back.next"][l]);
  }
});
it("none of them sounds like danger when somebody repeats it", () => { for (const l of all) for (const k of ["nudge_from", "nudge_go", "nudge_proud", "nudge_here", "nudge_rest", "nudge_kind", "nudge_thanks", "welcome_back"] as const) expect(sort(lineOf(k, l), l).is, `${l} ${k}`).not.toBe("danger"); });
