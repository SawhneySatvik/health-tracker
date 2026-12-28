import { readdirSync, readFileSync } from "node:fs";
import { readCard, type Card } from "@taal/cards";
import { fixed } from "@taal/rules";
import { DATA, dayOf, newId, Profile, type Entry } from "@taal/store";
import { describe, expect, it } from "vitest";
import camera from "../../../content/words/new/camera.json";
import front from "../../../content/words/new/front.json";
import nudges from "../../../content/words/new/nudges.json";
import food from "../../../content/food/dishes.json";
import { lineOf } from "@/coach/lines";
import { forLesson, personOf, planToday, type Held } from "@/device/person";
import { beatsOf } from "../home/real";
import { TAUGHT } from "../shell/languages";
import { EATEN, exampleDays } from "./days";

const approved = new Set(JSON.parse(readFileSync("content/approved.json", "utf8")).moves?.map?.((m: { id: string }) => m.id) ?? []);
const cards: Card[] = ["content/moves", "content/breaths"].flatMap((f) => readdirSync(f).filter((n) => /^[a-z0-9_]+\.yaml$/.test(n)).map((n) => readCard(readFileSync(`${f}/${n}`, "utf8"), n.slice(0, -5)))).filter((c) => !approved.size || approved.has(c.id));
const zone = "Asia/Kolkata", days = (iso: string) => { const now = new Date(iso), e = exampleDays({ name: "Asha", now, zone, cards }); return { ...e, now, today: dayOf(now, zone) }; };
const entries = (e: ReturnType<typeof days>) => e.logs.map((l) => ({ id: newId(), person_id: newId(), kind: l.kind, data: l.data, happened_at: l.at, day: dayOf(new Date(l.at), zone), source: "tap", sure: "said", replaces: null, gone: false }) as unknown as Entry);
const held = (e: ReturnType<typeof days>): Held => ({ profile: e.profile, entries: entries(e), now: e.now, zone, cards });

describe("the made-up days of the example", () => {
  it.each(["2026-12-28T04:30:00Z", "2026-12-28T00:10:00Z", "2026-12-28T17:00:00Z", "2027-01-01T06:00:00Z", "2027-02-28T09:00:00Z"])("are whole at %s", (iso) => {
    const e = days(iso);
    expect(Profile.parse(e.profile).name).toBe("Asha");
    for (const l of e.logs) { expect(DATA[l.kind].safeParse(l.data).success, JSON.stringify(l)).toBe(true); expect(Date.parse(l.at)).toBeLessThanOrEqual(+e.now); }
    const beats = beatsOf({ held: held(e), plan: e.plan });
    expect(beats.slice(0, 4).filter((b) => b === "done").length).toBeGreaterThanOrEqual(2); expect(beats.slice(5)).toEqual(["open", "open"]);
  });
  it("say of the food only what our own table says", () => {
    for (const d of Object.values(EATEN)) { const t = (food.dishes as { id: string; measure: string; kcal: number[]; protein_g: number[] }[]).find((x) => x.id === d.dish)!; expect([d.how_much, d.kcal, d.protein_g]).toEqual([t.measure, t.kcal, t.protein_g]); }
  });
  it("make today lighter after five hours of sleep, by our own rules and not by us", () => { const e = days("2026-12-28T06:00:00Z"); expect(planToday(held(e), e.plan).why).toContain("sleep:5"); });
  it("belong to somebody the rules let move", () => { const h = held(days("2026-12-28T06:00:00Z")); expect(personOf(h).facts.gate).toBe("go"); expect(forLesson(h)).toBeTruthy(); });
});

describe("the lines the first page borrows", () => {
  it.each(TAUGHT)("are the app's own in %s", (l) => {
    expect(front["front.safety.words"][l]).toBe(fixed("emergency", l)); expect(front["front.languages.line"][l]).toBe(lineOf("rest", l));
    const recorded = JSON.parse(readFileSync(`public/lines/${l}/index.json`, "utf8")) as Record<string, string>;
    for (const words of [front["front.languages.line"][l], nudges["nudge.here"][l]]) expect(readdirSync(`public/lines/${l}`)).toContain(recorded[words]);
    expect(camera["camera.untested"][l]).toBeTruthy();
  });
});
