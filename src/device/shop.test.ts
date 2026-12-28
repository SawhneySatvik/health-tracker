import { readFileSync } from "node:fs";
import type { PlannedMeal } from "@taal/store";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import needsFile from "../../content/food/needs.json";
import shelfFile from "../../content/food/shelf.json";
import { written } from "../../tools/food/needs.ts";
import { PLANNED } from "../../tools/food/planned.ts";
import { TAUGHT } from "../screens/shell/languages";
import { AISLES, forgetShop, gotOf, hasIt, rounded, shopping, shopUntil, tick, type Needs, type Over, type Shelf } from "./shop";

const NEEDS = needsFile.needs as unknown as Needs, SHELF = shelfFile as unknown as Shelf;
const meal = (day: string, slot: PlannedMeal["slot"], parts: PlannedMeal["parts"], entry_id: string | null = null): PlannedMeal => ({ day, slot, parts, entry_id });
const WEEK = [meal("2026-12-27", "dinner", [{ dish: "paneer", n: 1 }]), meal("2026-12-28", "lunch", [{ dish: "dal", n: 1 }, { dish: "roti", n: 2 }], "x"), meal("2026-12-28", "dinner", [{ dish: "rice", n: 1 }, { dish: "banana", n: 1 }]), meal("2026-12-30", "dinner", [{ dish: "rice", n: 1 }, { dish: "banana", n: 2 }])];
/** What is logged of a meal: here all of it, or nothing. */
const OVER: Over = { eaten: (m) => new Set(m.entry_id ? m.parts.map((p) => p.dish) : []), past: () => false };

describe("the shopping list", () => {
  it("knows a recipe for every dish a week can be made of, and a shelf for everything in it, in every language", () => {
    expect(PLANNED.filter((d) => !Object.keys(NEEDS[d] ?? {}).length)).toEqual([]);
    for (const [dish, need] of Object.entries(NEEDS)) for (const [id, g] of Object.entries(need)) { expect(SHELF.items[id], `${dish} needs ${id}`).toBeDefined(); expect(g).toBeGreaterThan(0); expect(g, `${dish} ${id}`).toBeLessThan(400); }
    for (const [id, s] of Object.entries(SHELF.items)) { expect(AISLES).toContain(s.aisle); if (s.unit === "piece" || s.unit === "slice") expect(s.piece, id).toBeGreaterThan(0); for (const l of TAUGHT) expect(s.names[l], `${id} ${l}`).toBeTruthy(); }
  });
  it("is made from the recipes as they are now", () => { expect(readFileSync("content/food/needs.json", "utf8")).toBe(written()); });
  it("adds up what is still to come, and neither the days gone by nor what was eaten", () => {
    const all = shopping(WEEK, "2026-12-28", NEEDS, SHELF, OVER), has = all.map((t) => t.id); expect(has).toContain("rice"); expect(has).toContain("banana"); expect(has).not.toContain("paneer"); expect(has).not.toContain("atta");
    const rice = all.find((t) => t.id === "rice")!.much!; expect(rice.unit).toBe("g"); expect(rice.n % 25).toBe(0); expect(rice.n).toBeGreaterThanOrEqual(NEEDS.rice.rice * 2); expect(shopUntil(WEEK, "2026-12-28", OVER)).toBe("2026-12-30");
    const fruit = all.find((t) => t.id === "banana")!.much!; expect(fruit.unit).toBe("piece"); expect(fruit.n).toBe(3);
  });
  it("is empty when everything is eaten, and stands in the order of a shop", () => {
    expect(shopping(WEEK.map((m) => ({ ...m, entry_id: "x" })), "2026-12-28", NEEDS, SHELF, OVER)).toEqual([]); expect(shopUntil([], "2026-12-28", OVER)).toBeNull();
    const at = shopping(PLANNED.map((d, i) => meal("2026-12-28", i % 2 ? "lunch" : "dinner", [{ dish: d, n: 1 }])), "2026-12-28", NEEDS, SHELF, OVER).map((t) => AISLES.indexOf(t.aisle)); expect(at).toEqual([...at].sort((a, b) => a - b));
  });
  it("keeps the dishes of a meal that aren't eaten yet, when another one of it is", () => {
    const half = [meal("2026-12-28", "dinner", [{ dish: "lobia", n: 1 }, { dish: "tori", n: 1 }, { dish: "roti", n: 2 }], "x")], over: Over = { eaten: () => new Set(["tori"]), past: () => false }, has = shopping(half, "2026-12-28", NEEDS, SHELF, over).map((t) => t.id);
    for (const id of Object.keys(NEEDS.lobia)) if (SHELF.items[id]) expect(has).toContain(id); expect(has).toContain("atta"); expect(Object.keys(NEEDS.tori).filter((id) => !NEEDS.lobia[id] && !NEEDS.roti[id] && has.includes(id))).toEqual([]); expect(shopUntil(half, "2026-12-28", over)).toBe("2026-12-28");
  });
  it("leaves out a meal whose hour has passed", () => { const over: Over = { ...OVER, past: (m) => m.day === "2026-12-28" }; expect(shopping(WEEK, "2026-12-28", NEEDS, SHELF, over).find((t) => t.id === "banana")!.much).toEqual({ n: 2, unit: "piece" }); });
  it("says one apple for one apple", () => { for (const [dish, n] of [["apple", 1], ["orange", 1], ["banana", 2], ["cucumber", 1]] as const) expect(shopping([meal("2026-12-28", "snack", [{ dish, n }])], "2026-12-28", NEEDS, SHELF, OVER).find((t) => t.id === dish)?.much, dish).toEqual({ n, unit: "piece" }); });
  it("gives no amount for what nobody weighs, and says kilos and litres where there are that many", () => {
    const all = shopping(Array.from({ length: 28 }, (_, i) => meal("2026-12-28", "lunch", [{ dish: i % 2 ? "rice" : "milk", n: 2 }, { dish: "sambar", n: 1 }])), "2026-12-28", NEEDS, SHELF, OVER);
    for (const t of all) if (t.aisle === "home") expect(t.much).toBeNull(); expect(all.find((t) => t.id === "rice")!.much!.unit).toBe("kg"); expect(all.find((t) => t.id === "milk")!.much!.unit).toBe("l");
  });
  it("rounds up, never down, in steps somebody would ask for", () => { expect([1, 25, 26, 101, 480, 501, 1001].map(rounded)).toEqual([25, 25, 50, 150, 500, 600, 1250]); });
});

describe("what is in the bag", () => {
  const RICE = { id: "rice", need: 500 }, ATTA = { id: "atta", need: 250 };
  const box = new Map<string, string>(); let full = false;
  beforeEach(() => { box.clear(); full = false; vi.stubGlobal("localStorage", { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => { if (full) throw new Error("full"); box.set(k, v); }, removeItem: (k: string) => void box.delete(k) }); forgetShop(); });
  afterAll(() => vi.unstubAllGlobals());
  it("is kept for this week and not for the next one, and forgotten with the person", () => {
    tick("2026-12-28", RICE, true); tick("2026-12-28", ATTA, true); tick("2026-12-28", ATTA, false); expect(gotOf("2026-12-28")).toEqual({ rice: 500 }); expect(JSON.parse(localStorage.getItem("taal.shop")!)).toEqual({ week: "2026-12-28", got: { rice: 500 } });
    expect(gotOf("2027-01-04")).toEqual({}); tick("2027-01-04", ATTA, true); expect(gotOf("2027-01-04")).toEqual({ atta: 250 }); forgetShop(); expect(gotOf("2027-01-04")).toEqual({}); expect(localStorage.getItem("taal.shop")).toBeNull();
  });
  it("is not enough any more when a swap needs more of it, and still enough when it needs less", () => { const got = tick("2026-12-28", RICE, true); expect(hasIt(got, RICE)).toBe(true); expect(hasIt(got, { id: "rice", need: 750 })).toBe(false); expect(hasIt(got, { id: "rice", need: 250 })).toBe(true); expect(hasIt(got, ATTA)).toBe(false); expect(hasIt(tick("2026-12-28", { id: "salt", need: 0 }, true), { id: "salt", need: 0 })).toBe(true); });
  it("opens with nothing ticked when what is kept can't be read", () => { for (const bad of ["{nonsense", '{"week":5}', '{"week":"2026-12-28","got":["rice"]}', "null"]) { localStorage.setItem("taal.shop", bad); expect(gotOf("2026-12-28")).toEqual({}); } });
  it("lasts until the page closes where nothing can be kept", () => { full = true; tick("2026-12-28", RICE, true); expect(gotOf("2026-12-28")).toEqual({ rice: 500 }); });
});
