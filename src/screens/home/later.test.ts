import { NOBODY, type Profile } from "@taal/store";
import { describe, expect, it } from "vitest";
import type { Held } from "@/device/person";
import { laterAsk } from "./later";

const DONE: Profile = { ...NOBODY, birth_year: 1992, talk_level: "less", ready_at: "2026-12-20T08:00:00+05:30", setup: { goal: "stronger", screen: [false, false, false, false, false, false, false, true], doctor_agreed: false, food_type: "veg", height_cm: 160, weight_kg: 60, sex: "woman", meal_times: { breakfast: "08:00", lunch: "13:00", dinner: "20:00" } } };
const ask = (p: Partial<Profile>, asked: Record<string, string[]> = {}, now = "2026-12-26T10:00:00+05:30") => laterAsk({ profile: { ...DONE, ...p }, entries: [], now: new Date(now), zone: "Asia/Kolkata", cards: [] } as unknown as Held, asked);
const setup = (change: Partial<Profile["setup"]>) => ({ setup: { ...DONE.setup, ...change } });

describe("one question a day", () => {
  it("asks nothing when nothing is open, on the first day, or before setup is done", () => {
    expect(ask({})).toBeNull(); expect(ask({ birth_year: null, ready_at: "2026-12-26T08:00:00+05:30" })).toBeNull(); expect(ask({ birth_year: null, ready_at: null })).toBeNull(); expect(ask({ birth_year: null })).toBe("year");
  });
  it("puts what keeps someone safe first", () => {
    expect(ask({ birth_year: null, setup: {} })).toBe("health"); expect(ask({ birth_year: null, medicines: [{ id: crypto.randomUUID(), name: "Telma", ingredient: "", strength: null, times: [], food: "any", active: true }] })).toBe("medicine_time");
  });
  it("asks one a day, comes back once after two weeks, and then never again", () => {
    const two = { birth_year: null, ...setup({ meal_times: null }) }; expect(ask(two)).toBe("meals"); expect(ask(two, { meals: ["2026-12-26"] })).toBeNull(); expect(ask(two, { meals: ["2026-12-25"] })).toBe("year");
    expect(ask(two, { meals: ["2026-12-12"] })).toBe("meals"); expect(ask({ ...setup({ meal_times: null }) }, { meals: ["2026-11-12", "2026-11-28"] })).toBeNull();
  });
  it("asks for height and weight only of someone whose food we may work out", () => {
    const gap = { height_cm: null, weight_kg: null }; expect(ask(setup(gap))).toBe("size"); expect(ask({ ...setup(gap), marks: [{ kind: "no_weight_goals", until: null }] })).toBeNull();
    expect(ask(setup({ ...gap, screen: [false, false, false, true, false, false, false, true] }))).toBeNull(); expect(ask({ ...setup(gap), concerns: [{ id: crypto.randomUUID(), kind: "condition", what: "eating_disorder", state: "now" }] })).toBeNull();
  });
});
