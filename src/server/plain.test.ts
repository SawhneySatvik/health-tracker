import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { counts, plainText } from "./plain";
import { SWITCHES, type Switch } from "@/switches";
import about from "../../content/words/new/about.json";
import features from "../../content/words/new/features.json";
import privacy from "../../content/words/new/privacy.json";
import safety from "../../content/words/new/safety.json";
import { PAGES } from "@/screens/shell/pages";
import { openHref, OPEN_MOVES } from "@/screens/shell/preview";
import { TAUGHT } from "@/screens/shell/languages";
import { fill } from "@/screens/shell/say";
import { ABOUT_PARTS, featuresOf, MEASURED, nameOf, PRIVACY_KNOWS, PRIVACY_OWES, privacyParts, safetyParts, textOf, ways, type Switches } from "@/screens/plain/pages";

const all = Object.keys(SWITCHES) as Switch[], set = (on: readonly Switch[]) => Object.fromEntries(all.map((s) => [s, on.includes(s)])) as Switches;
const none = set([]), every = set(all), next = set(["camera", "welcome", "replan", "amma", "front", "card"]);
type Table = Record<string, Record<string, string>>;
const en = (t: object, k: string) => (t as Table)[k].en;
const roots = readdirSync("src/app", { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith("page.tsx")).map((f) => `/${f.replace(/\/?page\.tsx$/, "")}`);
const opens = (href: string) => { const at = href.split(/[?#]/)[0]; return roots.some((r) => new RegExp(`^${r.replace(/\[[^\]]+\]/g, "[^/]+")}$`).test(at)); };

describe("the four plain pages", () => {
  it("know every switch: what a new part keeps or sends has to be written down before it can open", () => expect([...PRIVACY_KNOWS, ...PRIVACY_OWES].sort()).toEqual([...all].sort()));
  it("don't let a part go live that they say nothing about", () => { if (process.env.VERCEL_ENV === "production") expect(PRIVACY_OWES.filter((s) => SWITCHES[s])).toEqual([]); });
  it("speak of the camera, the person to call and the buddy only where those are open", () => {
    const said = (on: Switches) => [...ways(on).map((w) => w.row), ...privacyParts(on).flatMap((p) => [p.title, ...p.lines]), ...safetyParts(on).flatMap((p) => [p.title, ...p.lines]), ...featuresOf(on).map((f) => f.id)].join(" ");
    for (const word of ["camera", "amma", "buddy", "push", "card", "example"]) expect(said(none)).not.toMatch(new RegExp(`\\b${word}\\b`));
    expect(said(next)).toMatch(/privacy\.camera/); expect(said(next)).toMatch(/safety\.camera/); expect(said(next)).not.toMatch(/buddy|push/); expect(said(every)).toMatch(/privacy\.buddy\.2/);
  });
  it("use every line that was written for them", () => {
    // one part changes the words of another, so both ways are read
    const used = new Set<string>([every, { ...every, watch: false }, { ...every, close: false }].flatMap((on) => [...ways(on).map((w) => w.row), ...privacyParts(on).flatMap((p) => [p.title, ...p.lines]), ...safetyParts(on).flatMap((p) => [p.title, ...p.lines]), ...ABOUT_PARTS.flatMap((p) => [p.title, ...p.lines]), ...featuresOf(on).flatMap((f) => [nameOf(f), textOf(f)])]));
    // what is left are the titles, the names of the columns and the words on links, which the pages name themselves
    const code = readdirSync("src/screens/plain").filter((f) => f.endsWith(".tsx")).map((f) => readFileSync(`src/screens/plain/${f}`, "utf8")).join("\n");
    const left = [about, features, privacy, safety].flatMap((t) => Object.keys(t)).filter((k) => !used.has(k) && !code.includes(`"${k}"`) && !/^privacy\.(is|way)\./.test(k)); expect(left).toEqual([]);
  });
  it("count what they count, and say what was measured as it was written down", () => {
    const n = counts(), how = readFileSync("doc/TESTING.md", "utf8"), { despair, wrong } = MEASURED;
    expect(n.moves).toBe(Object.keys(JSON.parse(readFileSync("content/approved.json", "utf8")) as object).length); expect(n.languages).toBe(TAUGHT.length); expect(n.dishes).toBeGreaterThan(200); expect(n.doctor).toBeGreaterThanOrEqual(TAUGHT.length);
    expect(how).toContain(`${despair.found} of ${despair.all}`); expect(how).toContain(`With no signal, ${despair.offline}`); expect(how).toContain(`${wrong.stopped} of ${wrong.all}`);
  });
  it("lead only to pages there are, and show a picture of each thing by day and by night", () => {
    for (const f of featuresOf(every)) { expect(opens(f.href), f.href).toBe(true); for (const light of ["day", "night"]) expect(existsSync(`public/features/${f.id}-${light}.avif`), `${f.id}-${light}`).toBe(true); }
    for (const p of ["/privacy", "/safety", "/features", "/about", ...OPEN_MOVES.map(openHref)]) expect(opens(p), p).toBe(true);
  });
  it("open with no signal once somebody has set up", () => { for (const p of ["/privacy", "/safety", "/features", "/about"]) expect(PAGES).toContain(p); });
});

describe("/llms.txt", () => {
  it.each([["with nothing new", none], ["as it goes live", next], ["with everything", every]] as const)("says all that the pages say, and nothing else, %s", (_, on) => {
    const text = plainText(on, counts()), n = counts(), b = { n: MEASURED.languages };
    const lines = [...ways(on).map((w) => en(privacy, w.row)), ...privacyParts(on).flatMap((p) => [p.title, ...p.lines]).map((k) => en(privacy, k)), ...safetyParts(on).flatMap((p) => [p.title, ...p.lines]).map((k) => fill(en(safety, k), b)), ...ABOUT_PARTS.flatMap((p) => [p.title, ...p.lines]).map((k) => fill(en(about, k), { n: n.languages })), ...featuresOf(on).flatMap((f) => [nameOf(f), textOf(f)].map((k) => fill(en(features, k), { n: f.count ? n[f.count] : 0 })))];
    for (const l of lines) expect(text).toContain(l);
    expect(text).not.toMatch(/\{\w+\}|undefined/);
    // no line in it that isn't a sentence of the pages, a heading, a link or the table
    const words = [about, features, privacy, safety].flatMap((t) => Object.keys(t).map((k) => en(t, k).split(/\{\w+\}/)[0].trim())).filter(Boolean);
    expect(text.split("\n").filter((l) => l.trim() && !/^https:|^\|/.test(l) && !words.some((w) => l.includes(w)))).toEqual(["# Taal", "## About"]);
  });
});
