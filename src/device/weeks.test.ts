// The week rules against the real cards: every kind of person gets days that are full, short enough and rested.
import { readdirSync, readFileSync } from "node:fs";
import { readCard, type Card } from "@taal/cards";
import { allowed, LIBRARY, minutesFor, readDose, tires, type Item } from "@taal/rules";
import { addDays, NOBODY, type Profile } from "@taal/store";
import { describe, expect, it } from "vitest";
import { onlyTo } from "@/server/approved";
import { newWeek, personOf, planToday, type Held } from "./person";

const cards = ["moves", "breaths"].flatMap((d) => readdirSync(`content/${d}`).filter((f) => /^[a-z_]+\.yaml$/.test(f)).flatMap((f): Card[] => { try { return [readCard(readFileSync(`content/${d}/${f}`, "utf8"), f.slice(0, -5))]; } catch { return []; } }));
const GOALS = ["move", "stronger", "lose", "calm", "manage"] as const, KITS = [["home", []], ["home", ["dumbbell", "dumbbells"]], ["gym", []], ["outside", []]] as const;
const held = (setup: object, more: Partial<Profile> = {}): Held => ({ profile: { ...NOBODY, ...more, setup: { screen: [false, false, false, false, false, false, false, true], food_type: "veg", ...setup } } as Profile, entries: [], now: new Date("2026-12-26T06:00:00Z"), zone: "Asia/Kolkata", cards });

describe("weeks made from the real cards", () => {
  it("fills every training day, inside the minutes, with nothing worked two days running", () => {
    for (const goal of GOALS) for (const [place, kit] of KITS) for (const days of [1, 2, 3, 4, 5, 6, 7]) for (const minutes of [15, 20, 30, 45]) {
      const h = held({ goal, place, kit, days, minutes }), week = newWeek(h), who = `${goal} ${place} ${kit.length} ${days}d ${minutes}m`, all = [...new Set(week.map((i) => i.day))], train = all.filter((d) => week.some((i) => i.day === d && i.kind === "move"));
      expect(train.length, who).toBe(days);
      const hard = (d: string) => new Set(week.filter((i) => i.day === d && i.kind === "move").flatMap((i) => { const x = readDose(i.what)!, c = cards.find((k) => k.id === x.id)!; return c.group === "yoga" || x.sets < 2 ? [] : tires(c); }));
      for (const d of train) {
        const mine = week.filter((i) => i.day === d && i.kind === "move");
        expect(minutesFor(mine as Item[], cards), `${who} ${d}`).toBeLessThanOrEqual(minutes);
        if (minutes >= 20) expect(mine.length, `${who} ${d}: ${mine.map((i) => i.what)}`).toBeGreaterThanOrEqual(2);
        for (const m of hard(d)) expect(hard(addDays(d, 1)).has(m), `${who} ${d} ${m}`).toBe(false);
      }
    }
  });
  it("offers only what is allowed, whatever someone lives with", () => {
    for (const what of ["high_blood_pressure", "heart", "knee", "lower_back", "shoulder", "wrist", "neck", "balance"]) {
      const h = held({ goal: "manage", days: 4, minutes: 30, place: "home", kit: [] }, { concerns: [{ id: "c", kind: "illness", what, since: null, state: "now", from: "setup" }] as never });
      for (const i of newWeek(h)) if (i.kind === "move" || i.kind === "breath") expect(allowed(cards.find((c) => c.id === readDose(i.what)!.id)!, personOf(h)).ok, `${what}: ${i.what}`).toBe(true);
    }
  });
  it("still makes a week when only a few movements were approved, or none", () => {
    for (const ids of [[], ["squat"], ["belly_breath"], ["squat", "push_up", "plank"], ["squat", "wall_push_up", "glute_bridge", "plank", "cat_cow", "belly_breath"]]) for (const goal of GOALS) {
      const has = (id: string) => ids.includes(id), few = cards.filter((c) => has(c.id)).map((c) => onlyTo(c, has)), h = { ...held({ goal, place: "home", kit: [], days: 4, minutes: 20 }), cards: few }, week = newWeek(h);
      for (const i of week) if (i.kind === "move" || i.kind === "breath") expect(ids, `${goal} ${ids}: ${i.what}`).toContain(readDose(i.what)!.id);
      expect(planToday(h, week), `${goal} ${ids}`).toBeDefined();
      if (ids.length > 2 && goal !== "calm") expect(week.some((i) => i.kind === "move"), `${goal} ${ids}`).toBe(true);
    }
  });
  it("knows how much of every card is a normal amount", () => expect(cards.filter((c) => !LIBRARY[c.id]).map((c) => c.id)).toEqual([]));
});
