import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import nudges from "../../../../content/words/new/nudges.json";
import story from "../../../../content/words/new/story.json";
import { APART } from "../scrub";
import { BREATH, breatheOn, breathAt, PARTS, reach, screens, startOf, STAY } from "./path";

const path = { count: 7, stay: 4 }, lines = (l: string) => JSON.parse(readFileSync(`public/lines/${l}/index.json`, "utf8")) as Record<string, string>, LANGUAGES = Object.keys(nudges["nudge.here"]) as (keyof (typeof nudges)["nudge.here"])[];

describe("the way down the page", () => {
  it("reaches every scene, where the buttons take you", () => { for (let i = 0; i < path.count; i++) expect(reach(startOf(i, path), path).x).toBeCloseTo(i, 9); });
  it("stands still in the long scene while the breath goes by", () => {
    const from = startOf(4, path); for (const u of [0, 0.3, 0.7, 0.999]) { const r = reach(from + u * STAY, path); expect(r.x).toBeCloseTo(4, 9); expect(r.q).toBeCloseTo(u, 9); }
    expect(reach(from + STAY + APART / 2, path).x).toBeCloseTo(4.5, 9);
  });
  it("never jumps and never goes back", () => { let was = reach(0, path); for (let s = 0.01; s <= screens(path); s += 0.01) { const now = reach(s, path); expect(now.x).toBeGreaterThanOrEqual(was.x - 1e-9); expect(now.x - was.x).toBeLessThan(0.02); expect(Math.abs(now.q - was.q)).toBeLessThan(0.02); was = now; } });
  it("ends at both ends", () => { expect(reach(-5, path)).toEqual({ x: 0, q: 0 }); expect(reach(99, path).x).toBeCloseTo(6, 9); });
  it("is a plain way when there is no long scene", () => { const plain = { count: 6, stay: -1 }; expect(screens(plain)).toBeCloseTo(5 * APART); expect(reach(startOf(5, plain), plain).x).toBeCloseTo(5, 9); });
});

describe("the breath", () => {
  it("fills, waits, empties and rests, and the way out is the longest", () => { expect([1, 5, 8, 11.5].map((t) => breathAt(t).part)).toEqual([0, 1, 2, 3]); expect(breathAt(4).full).toBe(1); expect(breathAt(11.5).full).toBe(0); expect(Math.max(...PARTS)).toBe(PARTS[2]); });
  it("has no step in it, all the way round and past its end", () => { for (let t = -BREATH; t < 2 * BREATH; t += 0.02) expect(Math.abs(breathAt(t + 0.02).full - breathAt(t).full)).toBeLessThan(0.012); });
  it("goes with the hand, back as well, and by itself once the hand rests", () => {
    expect(breatheOn(3, 0.25, 0, 0.016)).toBeCloseTo(3 + BREATH / 4, 9); expect(breatheOn(3, -0.25, 0, 0.016)).toBeCloseTo(3 - BREATH / 4, 9);
    expect(breatheOn(3, 0, 0.1, 0.016)).toBe(3); expect(breatheOn(3, 0, 5, 0.016)).toBeCloseTo(3.016, 9);
  });
});

describe("what the page promises", () => {
  it("has a recording of every line it offers to say", () => {
    for (const l of LANGUAGES) for (const key of ["nudge.here", "nudge.go"] as const) expect(lines(l)[nudges[key][l]], `${key} in ${l}`).toBeTruthy();
    for (const l of ["en", "hi"] as const) expect(lines(l)[story["story.ask.coach"][l]], `the answer in ${l}`).toBeTruthy();
  });
  it("shows those ten lines in letters that were made for them", () => {
    // when this fails: cut `public/fonts/line` again from the whole fonts, with these words, at weight 500, then change the words here
    expect(Object.values(nudges["nudge.here"])).toEqual(["I'm with you.", "मैं आपके साथ हूँ।", "আমি আপনার সঙ্গে আছি।", "நான் உங்க கூட இருக்கேன்.", "నేను మీతో ఉన్నాను.", "मी तुमच्यासोबत आहे.", "હું તમારી સાથે છું.", "ನಾನು ನಿಮ್ಮ ಜೊತೆಗಿದ್ದೇನೆ.", "ഞാൻ കൂടെയുണ്ട്.", "ମୁଁ ଆପଣଙ୍କ ସହ ଅଛି।"]);
  });
  it("gives the answer that the lesson gives", () => { expect(readFileSync("content/moves/reverse_lunge.yaml", "utf8")).toContain(story["story.ask.coach"].en); });
});

describe("the page's own sheet", () => {
  it("wins in whatever order the two sheets come", () => {
    const sheet = readFileSync("src/screens/first/story/story.module.css", "utf8").replace(/\/\*[^]*?\*\//g, "").replace(/\([^()]*(\([^()]*\)[^()]*)*\)/g, (inside) => inside.replaceAll(",", " "));
    const rules = [...sheet.matchAll(/([^{};]+)\{/g)].flatMap(([, all]) => all.split(",")).map((rule) => rule.trim()).filter((rule) => rule.startsWith(".") || rule.includes("[data-js]) ."));
    expect(rules.length).toBeGreaterThan(100); expect(rules.filter((rule) => !rule.includes(".story"))).toEqual([]);
  });
});

describe("a part that is switched off", () => {
  const CAMERA = "NEXT_PUBLIC_TAAL_CAMERA", BUDDY = "NEXT_PUBLIC_TAAL_BUDDY", WATCH = "NEXT_PUBLIC_TAAL_WATCH";
  const told = async (on: Record<string, string>) => { vi.resetModules(); for (const k of [CAMERA, BUDDY, WATCH]) vi.stubEnv(k, on[k] ?? ""); return import("./scenes"); };
  afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });
  it("is not spoken of, and the breath keeps its long scene", async () => {
    const all = await told({ [CAMERA]: "on", [BUDDY]: "on" }); expect(all.STORY.map((s) => s.id)).toEqual(["hello", "ask", "sees", "day", "mind", "people", "language"]); expect(all.MIND).toBe(4);
    const blind = await told({ [BUDDY]: "on" }); expect(blind.STORY.map((s) => s.id)).toEqual(["hello", "ask", "day", "mind", "people", "language"]); expect(blind.STORY[blind.MIND].id).toBe("mind");
  });
  it("says that it sees somebody move only where the camera counts", async () => {
    const hello = async (on: Record<string, string>) => (await told(on)).STORY[0]; expect(await hello({ [CAMERA]: "on", [WATCH]: "on" })).toMatchObject({ title: "first.squat.title", text: "first.squat.sees" });
    for (const on of [{}, { [CAMERA]: "on" }, { [WATCH]: "on" }] as Record<string, string>[]) expect(await hello(on)).toMatchObject({ title: "first.squat.title", text: "first.squat.text" });
  });
  it("leaves the help number standing when there is no buddy", async () => {
    const withBuddy = (await told({ [BUDDY]: "on" })).STORY.find((s) => s.id === "people")!, alone = (await told({})).STORY.find((s) => s.id === "people")!, title = (s: typeof alone) => (s.title as (l: string) => string)("en");
    expect(title(alone)).not.toBe(title(withBuddy)); expect(alone.Demo).not.toBe(withBuddy.Demo);
  });
});
