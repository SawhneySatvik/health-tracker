import { readFileSync, readdirSync } from "node:fs";
import { readCard } from "@taal/cards";
import { Entry, NOBODY, type PlanItem } from "@taal/store";
import { describe, expect, it } from "vitest";
import type { Held } from "@/device/person";
import { changed } from "./changed";
import { toLog } from "./pain";

const cards = readdirSync("content/moves").filter((f) => /^[a-z0-9_]+\.yaml$/.test(f)).map((f) => readCard(readFileSync(`content/moves/${f}`, "utf8"), f.slice(0, -5)));
const now = new Date("2026-12-28T06:00:00Z"), id = "0b8f0a64-9a53-4f0e-8a55-1f1b1d3f2a01";
const pain = Entry.parse({ id, person_id: "0b8f0a64-9a53-4f0e-8a55-1f1b1d3f2a02", happened_at: now.toISOString(), day: "2026-12-28", replaces: null, gone: false, ...toLog("knee", "left", "lot")! });
const held: Held = { profile: { ...NOBODY, ready_at: "2026-12-20T06:00:00Z", setup: { ...NOBODY.setup, goal: "stronger", minutes: 30, days: 4, screen: Array(8).fill(false) } } as Held["profile"], entries: [pain], cards, now, zone: "Asia/Kolkata" } as unknown as Held;
const item = (day: string, what: string, state = "to_do") => ({ id: `${day}${what}`, day, slot: "18:00", kind: "move", what, why: [], state, entry_id: null }) as unknown as PlanItem;

describe("what a pain changes", () => {
  it("is today, when today's plan uses that place", () => { const r = changed(held, [item("2026-12-28", "jump_squat 2x8"), item("2026-12-30", "jump_squat 2x8")], id, true); expect(r.day).toBeNull(); expect(r.c).not.toBeNull(); });
  it("is tomorrow, when today's plan doesn't use it and tomorrow's does", () => {
    const plan = [item("2026-12-28", "wall_push_up 2x8"), item("2026-12-29", "jump_squat 2x8"), item("2026-12-30", "jump_squat 2x8")];
    const r = changed(held, plan, id, true); expect(r.day).toBe("2026-12-29"); expect(r.c).not.toBeNull(); expect(r.why.length).toBeGreaterThan(0);
    expect(changed(held, plan, id, false)).toMatchObject({ day: null, c: null });
  });
  it("is nothing when only a later day uses it, or tomorrow is done", () => { expect(changed(held, [item("2026-12-29", "jump_squat 2x8", "done"), item("2026-12-31", "jump_squat 2x8")], id, true)).toMatchObject({ day: null, c: null }); });
});
