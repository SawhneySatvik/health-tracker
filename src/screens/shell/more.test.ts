import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TAUGHT, type Taught } from "./languages";
import { sayIn, type Table } from "./more";

const root = new URL("../../../", import.meta.url).pathname, folder = `${root}content/words/new/`;
const files = readdirSync(folder).filter((f) => f.endsWith(".json"));
const LETTERS: Record<Taught, RegExp> = { en: /[a-z]/i, hi: /[\u0900-\u097f]/, mr: /[\u0900-\u097f]/, bn: /[\u0980-\u09ff]/, gu: /[\u0a80-\u0aff]/, od: /[\u0b00-\u0b7f]/, ta: /[\u0b80-\u0bff]/, te: /[\u0c00-\u0c7f]/, kn: /[\u0c80-\u0cff]/, ml: /[\u0d00-\u0d7f]/ };
const blanks = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();
const code = ["src"].flatMap((d) => readdirSync(root + d, { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f) && !f.endsWith(".test.ts")).map((f) => readFileSync(`${root}${d}/${f}`, "utf8"))).join("\n");
const made = [...code.matchAll(/`([a-z_.]+\.\$\{[^`]*)`/g)].map((m) => new RegExp(`^${m[1].replace(/\./g, "\\.").replace(/\$\{[^}]*\}/g, "[a-z_0-9]+")}$`));

describe.each(files)("the new words in %s", (file) => {
  const table = JSON.parse(readFileSync(folder + file, "utf8")) as Table, keys = Object.keys(table);
  it("are there in all ten languages, with the same blanks", () => {
    expect(keys.filter((k) => Object.keys(table[k]).sort().join() !== [...TAUGHT].sort().join())).toEqual([]);
    expect(keys.flatMap((k) => TAUGHT.filter((l) => !table[k][l].trim() || blanks(table[k][l]) !== blanks(table[k].en)).map((l) => `${k} ${l}`))).toEqual([]);
  });
  it("are in their own letters, with no long dashes", () => {
    const spoken = keys.filter((k) => /[a-z]/i.test(table[k].en.replace(/\{\w+\}/g, "")));
    expect(spoken.flatMap((k) => TAUGHT.filter((l) => !LETTERS[l].test(table[k][l])).map((l) => `${k} ${l}`))).toEqual([]);
    expect(keys.flatMap((k) => TAUGHT.filter((l) => /[\u2013\u2014]/.test(table[k][l])).map((l) => `${k} ${l}`))).toEqual([]);
  });
  it("are all shown somewhere", () => expect(keys.filter((k) => !code.includes(`"${k}"`) && !made.some((m) => m.test(k)))).toEqual([]));
});

describe("saying a new line", () => {
  const table = { hello: Object.fromEntries(TAUGHT.map((l) => [l, `${l} {name}`])) } as unknown as Table;
  it("uses the language on the page, or English", () => {
    expect(sayIn(table, "ta")("hello", { name: "Asha" })).toBe("ta Asha");
    expect(sayIn(table, "pa")("hello", { name: "Asha" })).toBe("en Asha");
  });
});
