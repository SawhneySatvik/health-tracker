import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { rgb, TONES } from "@/field/tones";

const css = readFileSync(new URL("../../app/globals.css", import.meta.url), "utf8");
const block = (start: string) => css.slice(css.indexOf(start)).split("}")[0];
const colours = (text: string) => Object.fromEntries([...text.matchAll(/--(\w+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]));
const night = colours(block(":root {")), day = colours(block(':root[data-light="day"] {'));
const light = (hex: string) => rgb(hex).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

describe("the colours", () => {
  it("are the same for the page and for what is drawn behind it", () => {
    for (const [name, set] of [["night", night], ["day", day]] as const) { expect(TONES[name].page).toBe(set.page); expect(TONES[name].ink).toBe(set.ink); }
  });
  it("are the same when the page has no scripts", () => {
    expect(colours(block(":root:not([data-js]) {"))).toEqual(day);
  });
  it.each([["night", night], ["day", day]])("give text enough contrast at %s", (_, set) => {
    for (const text of ["ink", "soft", "lit", "stop", "rest"]) for (const under of ["ink", "soft"].includes(text) ? ["page", "lift"] : ["page"]) expect(contrast(set[text], set[under]), `${text} on ${under}`).toBeGreaterThanOrEqual(4.5);
    expect(contrast(set.page, set.ink)).toBeGreaterThanOrEqual(4.5);
    // icons on a raised surface, and squares still to come, are not text but have to be seen
    expect(contrast(set.lit, set.lift)).toBeGreaterThanOrEqual(3);
    expect(contrast(set.open, set.page)).toBeGreaterThanOrEqual(3);
  });
});
