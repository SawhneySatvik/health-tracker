import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LANGUAGES } from "./languages";
import { fill } from "./words";

const root = new URL("../../../", import.meta.url).pathname;
const read = (id: string) => JSON.parse(readFileSync(`${root}content/words/${id}.json`, "utf8")) as Record<string, string>;
const ready = LANGUAGES.filter((l) => l.ready).map((l) => l.id), en = read("en"), keys = Object.keys(en);
const blanks = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();

describe("the words on screen", () => {
  it("has a file for each language that is ready, and offers no other", () => {
    expect(LANGUAGES).toHaveLength(11);
    expect(ready.filter((id) => !existsSync(`${root}content/words/${id}.json`))).toEqual([]);
  });
  it.each(ready)("has every line in %s, with the same blanks", (id) => {
    const words = read(id);
    expect(keys.filter((k) => !words[k]?.trim())).toEqual([]);
    expect(Object.keys(words).filter((k) => !(k in en))).toEqual([]);
    expect(keys.filter((k) => blanks(words[k]) !== blanks(en[k]))).toEqual([]);
  });
  it.each(ready)("uses no long dashes in %s", (id) => {
    expect(Object.values(read(id)).filter((t) => /[\u2013\u2014]/.test(t))).toEqual([]);
  });
  it("writes Hindi in its own letters", () => {
    // a line that is only blanks and signs, such as "3 × 8", has no letters in any language
    expect(Object.entries(read("hi")).filter(([k, t]) => !/[\u0900-\u097f]/.test(t) && /[a-z]/i.test(en[k].replace(/\{\w+\}/g, ""))).map(([k]) => k)).toEqual([]);
  });
  it("keeps no line that nothing shows", () => {
    const code = ["src/screens", "src/app", "src/device"].flatMap((d) => readdirSync(root + d, { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f) && !f.endsWith(".test.ts")).map((f) => readFileSync(`${root}${d}/${f}`, "utf8"))).join("\n");
    // a key may be put together, as in `home.${realm}.${tab}`
    const made = [...code.matchAll(/`([a-z_.]+\.\$\{[^`]*)`/g)].map((m) => new RegExp(`^${m[1].replace(/\./g, "\\.").replace(/\$\{[^}]*\}/g, "[a-z_0-9]+")}$`));
    expect(keys.filter((k) => !code.includes(`"${k}"`) && !made.some((m) => m.test(k)))).toEqual([]);
  });
  it("fills in blanks, and leaves one it knows nothing about", () => {
    expect(fill("{done} of 7", { done: 4 })).toBe("4 of 7");
    expect(fill("{who}")).toBe("{who}");
  });
});
