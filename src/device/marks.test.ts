import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "@taal/store";

// With something that can ring, a danger sign leaves two marks more, and a page that saves nothing asks first whether somebody is here.
let profile = { marks: [], setup: {} } as unknown as Profile, here = true; const holdFor = vi.fn();
vi.mock("@/switches", () => ({ SWITCHES: { buddy: false, push: true, ring: false } }));
vi.mock("./buddy", () => ({ holdFor, holdOf: (s: string) => (s === "emergency" ? "until_moved" : "today") }));
vi.mock("./here", () => ({ somebodyHere: async () => here }));
vi.mock("./taal", () => ({ zoneHere: () => "Asia/Kolkata", openTaal: async () => ({ profile: () => profile, saveProfile: async (p: Partial<Profile>) => { profile = { ...profile, ...p }; } }) }));
const { afterDanger, markIfHere } = await import("./danger"), now = new Date("2026-12-26T05:00:00Z"), until = "2026-12-26T22:30:00.000Z";
beforeEach(() => { profile = { marks: [], setup: {} } as unknown as Profile; holdFor.mockClear(); });

describe("the marks that take the quiet to their other devices", () => {
  it("say until when, and never which sign it was", () => {
    expect(afterDanger(profile, "despair", now, "Asia/Kolkata").marks).toContainEqual({ kind: "quiet", until }); expect(afterDanger(profile, "despair", now, "Asia/Kolkata").marks!.some((m) => m.kind === "still")).toBe(false);
    const p = { ...profile, ...afterDanger(profile, "emergency", now, "Asia/Kolkata") }; expect(p.marks).toContainEqual({ kind: "still", until });
    // a lighter one the next day doesn't end the wait after chest pain
    expect(afterDanger(p, "dizzy", new Date("2026-12-27T05:00:00Z"), "Asia/Kolkata").marks).toEqual(expect.arrayContaining([{ kind: "still", until }, { kind: "quiet", until: "2026-12-27T22:30:00.000Z" }]));
  });
  it("aren't left by a first visitor to a page that saves nothing", async () => {
    here = false; await markIfHere("emergency"); expect(holdFor).not.toHaveBeenCalled(); expect(profile.marks).toEqual([]); here = true; await markIfHere("emergency"); expect(holdFor).toHaveBeenCalledWith("emergency"); expect(profile.marks.length).toBeGreaterThan(1);
  });
});
