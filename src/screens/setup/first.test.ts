import { readdirSync, readFileSync } from "node:fs";
import { readCard, type Card } from "@taal/cards";
import table from "../../../content/medicines/table.json";
import { NOBODY, type Profile } from "@taal/store";
import { afterEach, describe, expect, it, vi } from "vitest";
import { newWeek, type Held } from "@/device/person";
import { afterDanger } from "@/device/danger";
import { dangerIn } from "../buddy/Help";
import { findMoves } from "../move/find";
import { firstWeek, heeded, opens } from "./first";
import { answerActive, answerHealth, answerMedicines, answerRest, tickHealth, tickPart } from "./steps";

const files = readdirSync("content/moves").filter((f) => f.endsWith(".yaml")), read = (f: string) => readCard(readFileSync(`content/moves/${f}`, "utf8"), f.split(".")[0]);
const cards: Card[] = files.filter((f) => f.split(".").length === 2).map(read), now = new Date("2026-12-28T06:00:00Z");
const ready = (() => { let p: Profile = { ...NOBODY, setup: { goal: "stronger", days: 7, minutes: 30, place: "home", kit: ["dumbbell", "dumbbells"], food_type: "veg" }, birth_year: 1990 }; for (const c of [answerHealth(p, [])]) p = { ...p, ...c }; p = { ...p, ...answerActive(p, true) }; return { ...p, ...answerMedicines(p, []) }; })();
const held = (profile: Profile): Held => ({ profile, entries: [], now, zone: "Asia/Kolkata", cards }), moves = (h: Held) => firstWeek(h).filter((i) => i.kind === "move"), named = (...parts: string[]) => { let p = ready; for (const w of parts) p = { ...p, ...tickPart(p, w) }; return { ...p, ...answerRest(p) }; };

describe("the first week", () => {
  const lines = (h: Held) => firstWeek(h).map((i) => `${i.day} ${i.what}`);
  it("is the one the rules make", () => expect(lines(held(ready))).toEqual(newWeek(held(ready)).map((i) => `${i.day} ${i.what}`)));
  it("has no movement on a day that ended with a danger sign, and is itself again the day after", () => {
    const over = { ...ready, ...afterDanger(ready, "despair", now, "Asia/Kolkata") }, all = moves(held(over)); expect(newWeek(held(over)).some((i) => i.kind === "move")).toBe(false);
    expect(all.some((i) => i.day === "2026-12-28")).toBe(false); expect(all.filter((i) => i.day > "2026-12-28").map((i) => i.what)).toEqual(moves(held(ready)).filter((i) => i.day > "2026-12-28").map((i) => i.what)); expect(all.length).toBeGreaterThan(0);
  });
  it("has none at all after chest pain, until the question is answered again", () => { const over = { ...ready, ...afterDanger(ready, "emergency", now, "Asia/Kolkata") }; expect(over.setup.screen![0]).toBeNull(); expect(moves(held(over))).toEqual([]); });
});
describe("what the week says about a named part", () => {
  it("is only said when some movement is really left out for it", () => {
    expect(heeded(held(ready))).toEqual([]); expect(heeded(held(named("knee")))).toEqual(["knee"]); expect(heeded(held(named("knee", "lower_back"))).sort()).toEqual(["knee", "lower_back"]);
    const hard = cards.filter((c) => c.not_today.includes("knee") || c.caution.some((x) => x.who === "knee" && x.do !== "short_hold")).map((c) => c.id); for (const i of moves(held(named("knee")))) expect(hard).not.toContain(i.what.split(" ")[0]);
    expect(heeded({ ...held(named("knee")), cards: [] })).toEqual([]);
  });
  it("is nothing where no movement is offered anyway", () => { const p = named("knee"); expect(heeded(held({ ...p, ...tickHealth(p, 0) }))).toEqual([]); });
});
describe("whether the next page can open", () => {
  afterEach(() => vi.unstubAllGlobals());
  const here = () => vi.stubGlobal("location", { origin: "https://taal.test" });
  it("is yes when it is kept here, and our server isn't asked", async () => { here(); const f = vi.fn(); vi.stubGlobal("fetch", f); vi.stubGlobal("caches", { match: async (u: string) => (u === "https://taal.test/home" ? {} : undefined) }); expect(await opens("/home")).toBe(true); expect(f).not.toHaveBeenCalled(); });
  it("is what our server says when it isn't, and no without a signal", async () => {
    here(); vi.stubGlobal("caches", { match: async () => undefined }); vi.stubGlobal("fetch", async () => ({ ok: true })); expect(await opens("/home")).toBe(true); vi.stubGlobal("fetch", async () => ({ ok: false })); expect(await opens("/home")).toBe(false);
    vi.stubGlobal("fetch", async () => { throw new TypeError("no signal"); }); expect(await opens("/home")).toBe(false); vi.stubGlobal("caches", { match: async () => { throw new Error("private window"); } }); expect(await opens("/home")).toBe(false);
  });
});
describe("the danger check in the boxes", () => {
  it("hears what the report typed", () => {
    for (const t of ["I want to die", "I took 30 sleeping pills to end my life", "I have not eaten for three days and I want to die", "I have chest pain and can't breathe"]) expect(dangerIn(t)?.sign, t).toBeTruthy();
  });
  it("stays quiet for the name of every movement, in every language, and for 'chest'", () => {
    const told = files.filter((f) => f.split(".").length === 3).map((f) => readFileSync(`content/moves/${f}`, "utf8").match(/^name: *"?(.+?)"?$/m)![1]), names = [...new Set([...told, ...cards.flatMap((c) => [...Object.values(c.names), ...c.heard_as])])]; expect(names.length).toBeGreaterThan(cards.length); expect(names.filter((t) => dangerIn(t))).toEqual([]);
    for (const t of ["chest", "Chest ", "छाती", "knee", "back pain", "legs", "yoga for sleep"]) expect(dangerIn(t), t).toBeNull(); expect(findMoves(cards, "all", "chest").length).toBeGreaterThan(0);
  });
  it("stays quiet while one is still being typed", () => { const half = [...new Set(cards.flatMap((c) => Array.from({ length: c.names.en?.length ?? 0 }, (_, k) => c.names.en!.slice(0, k + 1))))]; expect(half.length).toBeGreaterThan(300); expect(half.filter((t) => dangerIn(t))).toEqual([]); });
  it("stays quiet for the names on a strip, common allergies and names of people", () => {
    expect(table.medicines.flatMap((m) => m.match).filter((n) => dangerIn(n) || dangerIn(`${n} 500`))).toEqual([]);
    expect(["milk", "peanuts, milk and egg", "मूँगफली", "shellfish", "gluten", "Asha", "Maran", "Mritunjay", "मृत्युंजय", "Amar", "Priya", "Khushi", "Dolly", "Kiran"].filter((n) => dangerIn(n))).toEqual([]);
  });
});
