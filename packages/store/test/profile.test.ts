import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { marksNow, newId, NOBODY, openStore, wholeSetup } from "../src/index.ts";

const open = (indexedDB = new IDBFactory()) => openStore({ name: "p", engine: { indexedDB, IDBKeyRange }, zone: () => "Asia/Kolkata", signal: { online: () => false, watch: () => () => {} } });

describe("the person, on the device", () => {
  it("keeps what was given when setup is left half way, and after the app is closed", async () => {
    const disk = new IDBFactory(), a = await open(disk);
    expect(a.profile()).toEqual(NOBODY);
    await a.saveProfile({ setup: { goal: "calm" } }); await a.saveProfile({ name: "Meena" }); await a.close();
    const b = await open(disk); expect(b.profile()).toMatchObject({ name: "Meena", setup: { goal: "calm" }, ready_at: null }); await b.close();
  });
  it("refuses what doesn't fit, and keeps what was there", async () => {
    const s = await open(); await s.saveProfile({ birth_year: 1992 });
    await expect(s.saveProfile({ medicines: [{ id: newId(), name: "", ingredient: "", strength: null, times: ["25:00"], food: "any", active: true }] })).rejects.toThrow();
    expect(s.profile().birth_year).toBe(1992); expect(s.profile().medicines).toEqual([]); await s.close();
  });
  it("goes into the download, and goes when everything is deleted", async () => {
    const s = await open(); await s.saveProfile({ name: "Meena", medicines: [{ id: newId(), name: "Telma 40", ingredient: "", strength: null, times: ["08:00"], food: "any", active: true }] });
    expect((await s.download()).text).toMatch(/Telma 40/);
    await s.deleteEverything(); expect(s.profile()).toEqual(NOBODY); await s.close();
  });
  it("never opens a workout by skipping the health questions", () => expect(wholeSetup({}, "Asia/Kolkata").screen).toEqual(Array(8).fill(null)));
  it("lets a day's mark run out, and keeps one a person must take off", () => {
    const marks = [{ kind: "today_over" as const, until: "2026-12-26T22:30:00Z" }, { kind: "no_weight_goals" as const, until: null }];
    expect(marksNow(marks, Date.parse("2026-12-26T12:00:00Z"))).toEqual(["today_over", "no_weight_goals"]); expect(marksNow(marks, Date.parse("2026-12-27T12:00:00Z"))).toEqual(["no_weight_goals"]);
  });
});
