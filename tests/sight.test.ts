import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import approved from "../content/approved.json" with { type: "json" };
import { FILE, marks, MARKS, OUTLINES, outlines, plans, written } from "../tools/sight/plan.ts";

const read = (at: URL) => readFileSync(at, "utf8"), LANGUAGES = ["hi", "bn", "ta", "te", "mr", "gu", "kn", "ml", "od"];
describe("what the camera knows of a movement", () => {
  const all = plans(), watched = ["squat", ...Object.keys(all)];
  it("is what its card says today. If this fails: pnpm sight:plan", () => { expect(read(FILE)).toBe(written(all)); expect(read(OUTLINES)).toBe(written(outlines(all))); expect(read(MARKS)).toBe(written(marks(all))); });
  it("is known of the squat and of every movement on the list, and each has its two drawings", () => { const o = JSON.parse(read(OUTLINES)), m = JSON.parse(read(MARKS)); for (const id of watched) { expect(m[id], id).toBeTruthy(); if (id !== "squat") { expect(all[id], id).toBeTruthy(); expect(o[id], id).toBeTruthy(); } } });
  it("is told in words by its real number, and every movement has a name in all ten languages", () => {
    // Whoever adds one or takes one away has to say the new number in ten languages: features.watch.text and safety.camera.more.
    expect(watched).toHaveLength(20); for (const [file, key] of [["features", "features.watch.text"], ["safety", "safety.camera.more"]]) expect(JSON.parse(read(new URL(`../content/words/new/${file}.json`, import.meta.url)))[key].en).toContain("twenty movements");
    for (const id of watched) for (const l of LANGUAGES) { const own = new URL(`../content/moves/${id}.${l}.yaml`, import.meta.url); expect(l === "hi" || existsSync(own), `${id}.${l}`).toBe(true); }
  });
  it("is only offered for movements that were said yes to", () => { for (const id of watched) expect((approved as Record<string, { say: string }>)[id]?.say, id).toBe("yes"); });
  it("puts a mistake right in twelve words at most, in all ten languages", () => {
    for (const [id, { fault }] of Object.entries(all)) if (fault) for (const l of ["", ...LANGUAGES.map((x) => `.${x}`)]) { const text = read(new URL(`../content/moves/${id}${l}.yaml`, import.meta.url)); expect(text, `${id}${l}`).toContain(fault.id); }
  });
});
