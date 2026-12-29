import { readdirSync, readFileSync, statSync } from "node:fs";
import { readCard, type Card } from "@taal/cards";
import { DATA, dayOf, Profile } from "@taal/store";
import { afterEach, describe, expect, it, vi } from "vitest";
import food from "../../../content/food/dishes.json";
import needs from "../../../content/food/needs.json";
import camera from "../../../content/words/new/camera.json";
import { shownOf } from "@/device/buddy";
import { plates } from "@/server/plates";
import { TAUGHT } from "../shell/languages";
import { ashaOf, dinner, LUNCH, lighter } from "./asha";

const approved = new Set(JSON.parse(readFileSync("content/approved.json", "utf8")).moves?.map?.((m: { id: string }) => m.id) ?? []);
const cards: Card[] = ["content/moves", "content/breaths"].flatMap((f) => readdirSync(f).filter((n) => /^[a-z0-9_]+\.yaml$/.test(n)).map((n) => readCard(readFileSync(`${f}/${n}`, "utf8"), n.slice(0, -5)))).filter((c) => !approved.size || approved.has(c.id));
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone, asha = (iso: string) => ashaOf({ name: "Asha", tablet: "Tablet", date: new Date(iso), zone, cards });

describe("Asha's day on the walk", () => {
  it.each(["2026-12-29T00:10:00Z", "2026-12-29T17:00:00Z", "2027-01-01T06:00:00Z", "2027-02-28T21:00:00Z"])("is the same at %s", (iso) => {
    const a = asha(iso), day = dayOf(new Date(iso), zone); expect(a.today).toBe(day); expect(Profile.safeParse(a.after.profile).success).toBe(true);
    for (const h of [a.before, a.after, a.evening]) for (const e of h.entries) { expect(DATA[e.kind].safeParse(e.data).success, JSON.stringify(e)).toBe(true); expect(Date.parse(e.happened_at)).toBeLessThanOrEqual(+h.now); }
    expect(a.before.entries.some((e) => e.day === day)).toBe(false); expect(a.after.entries.filter((e) => e.day === day).map((e) => e.kind)).toEqual(["sleep", "meal", "dose"]);
  });
  it("gets lighter by our own rules and not by us", () => {
    const { was, now, why } = lighter(asha("2026-12-29T09:00:00Z")); expect(why).toEqual(["sleep:5"]); expect(was.length).toBeGreaterThan(1); expect(now.map((i) => i.id)).toEqual(was.map((i) => i.id));
    for (const [i, w] of was.entries()) expect(now[i].what).toBe(w.what.replace(" 2x", " 1x"));
  });
  it("says of her lunch only what our own table says", () => {
    for (const d of LUNCH) { const t = (food.dishes as { id: string; measure: string; kcal: number[]; protein_g: number[] }[]).find((x) => x.id === d.dish)!, n = Number(d.how_much!.split(" ")[0]); expect(d.how_much).toBe(t.measure.replace("1 ", `${n} `)); expect(d.kcal).toEqual(t.kcal.map((x) => x * n)); expect(d.protein_g).toEqual(t.protein_g.map((x) => +(x * n).toFixed(1))); }
  });
  it("has a dinner that the rules made, and we know what goes into it", () => {
    const d = dinner(asha("2026-12-29T09:00:00Z"), plates())!; expect(d.counted).toBe(true); expect(d.meal.parts.length).toBeGreaterThan(1); for (const p of d.meal.parts) expect(needs.needs).toHaveProperty(p.dish);
  });
  it("lets her buddy see that she moved", () => { const a = asha("2026-12-29T09:00:00Z"), told = shownOf(a.evening.entries, a.plan, a.evening.now, zone); expect(told.days.find((d) => d.day === a.today)?.what).toBe("moved"); expect(JSON.stringify(told)).not.toMatch(/sleep|roti|tablet/i); });
});

describe("the walk", () => {
  const all = { CAMERA: "on", WATCH: "on", MEALS: "on", BUDDY: "on" };
  const way = async (on: Record<string, string>) => { vi.resetModules(); for (const k of Object.keys(all)) vi.stubEnv(`NEXT_PUBLIC_TAAL_${k}`, on[k] ?? ""); return import("./way"); };
  afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });
  it("has seven stops, and none for a part that is switched off", async () => {
    expect((await way(all)).STOPS).toEqual(["ask", "wrong", "sees", "say", "lighter", "plate", "buddy"]); expect((await way({ ...all, WATCH: "" })).STOPS).not.toContain("sees"); expect((await way({})).STOPS).toEqual(["ask", "wrong", "say", "lighter"]);
  });
  it("finds its stop in the address, and the first one in anything else", async () => {
    const { stopIn, nameOf, END } = await way(all); for (let i = 0; i <= END; i++) expect(stopIn(nameOf(i))).toBe(i);
    for (const odd of ["", "#", "#0", "#9", "#99", "#x", "#1.5", "#-2", "#words"]) expect(stopIn(odd)).toBe(0); expect(nameOf(-3)).toBe("#1"); expect(nameOf(40)).toBe("#8");
  });
  it("counts the recording with the app's own counter: six, with one thing to change at the second", async () => {
    await way(all); const { Counting, DOTS } = await import("./recording"), c = await Counting.open(), told: string[] = [];
    for (let t = 0; t < 13_300; t += 40) { const n = c.until(t), s = `${n.reps}${n.cue ? "!" : ""}`; if (told.at(-1) !== s) told.push(s); if (t > 500) expect(n.joints).toHaveLength(DOTS); }
    expect(told).toEqual(["0", "1", "2!", "3", "4", "5", "6"]); expect(c.until(0).reps).toBe(0); expect(c.until(3_000).reps).toBe(1); expect(statSync("public/tour/jack.mp4").size).toBeLessThan(700_000);
  });
  it("speaks only lines that are recorded, in every language", () => {
    for (const l of TAUGHT) {
      const index = JSON.parse(readFileSync(`public/lines/${l}/index.json`, "utf8")) as Record<string, string>, own = readFileSync(`content/moves/squat${l === "en" ? "" : `.${l}`}.yaml`, "utf8");
      const fix = (l === "en" ? /knees_cave.*fix: "([^"]*)"/ : /knees_cave: (.*)/).exec(own)![1].trim().replace(/^["']|["']$/g, "");
      for (const line of [fix, camera["camera.cue.chest"][l]]) expect(readdirSync(`public/lines/${l}`), `${l}: ${line}`).toContain(index[line]);
    }
  });
  it("opens no store and asks nothing that costs", () => {
    for (const f of readdirSync("src/screens/tour").filter((n) => /\.tsx?$/.test(n) && !n.includes("test"))) expect(readFileSync(`src/screens/tour/${f}`, "utf8"), f).not.toMatch(/openTaal|useTaal|enterExample|localStorage|sessionStorage|\bfetch\(|\/api\//);
  });
});
