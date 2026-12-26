import { expect, it } from "vitest";
import { toSheet } from "../src/sheet.ts";

it("writes logs first, in plain words, and never lets a spreadsheet run what someone said", () => {
  const text = toSheet({
    setup: [], concerns: [{ id: "c1", note: "=HYPERLINK(\"http://x\")", part: "@knee" }],
    entries: [{ id: "e1", data: { slot: "lunch", items: [{ dish: "dal, tadka", kcal: [120, 180] }, { dish: "rice" }] }, day: "2026-12-26" }, { id: "e2", data: { taken: true }, sure: "said", change: -5 }],
  });
  expect(text).toBe([
    "\uFEFFentries", "data,day,sure,change,id",
    "\"slot: lunch, items: dish: dal, tadka, kcal: 120, 180; dish: rice\",2026-12-26,,,e1", "taken: true,,said,-5,e2", "",
    "concerns", "note,part,id", "\"'=HYPERLINK(\"\"http://x\"\")\",'@knee,c1", "",
  ].join("\r\n"));
});
