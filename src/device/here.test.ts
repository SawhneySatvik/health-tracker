import "fake-indexeddb/auto";
import { afterEach, describe, expect, it, vi } from "vitest";

const store = { account: () => null as object | null, person: () => ({ local: true }), holds: () => ({ logs: 0, things: 0 }) }, openTaal = vi.fn(async () => store), markDanger = vi.fn();
vi.mock("./taal", () => ({ openTaal, zoneHere: () => "Asia/Kolkata" }));
vi.mock("./example", () => ({ inExample: () => false, EXAMPLE: "taal-example" }));
const { noDays, somebodyHere } = await import("./here"), stores = async () => (await indexedDB.databases()).map((d) => d.name), make = () => new Promise<void>((ok) => { const r = indexedDB.open("taal", 7); r.onupgradeneeded = () => { r.result.createObjectStore("lines"); }; r.onsuccess = () => { r.result.close(); ok(); }; });
afterEach(() => { vi.restoreAllMocks(); markDanger.mockClear(); openTaal.mockClear(); });

describe("whether somebody is here", () => {
  it("a mark that the sample left is nobody's days, so signing in doesn't ask whose they are", () => {
    const s = (logs: number, things: number, marks: number) => ({ holds: () => ({ logs, things }), profile: () => ({ marks: Array(marks).fill({ kind: "quiet", until: null }) }) }) as unknown as Parameters<typeof noDays>[0];
    expect(noDays(s(0, 0, 0))).toBe(true); expect(noDays(s(0, 2, 2))).toBe(true); expect(noDays(s(0, 3, 2))).toBe(false); expect(noDays(s(1, 2, 2))).toBe(false);
  });
  it("is no for a first visitor, and asking makes no store", async () => { expect(await somebodyHere()).toBe(false); expect(await somebodyHere()).toBe(false); expect(openTaal).not.toHaveBeenCalled(); expect(await stores()).toEqual([]); });
  it("goes by what the store holds, because every visit to the home page makes an empty one, and looking changes nothing in it", async () => {
    await make(); expect(await somebodyHere()).toBe(false); vi.spyOn(store, "holds").mockReturnValue({ logs: 1, things: 0 }); expect(await somebodyHere()).toBe(true);
    vi.spyOn(store, "holds").mockReturnValue({ logs: 0, things: 0 }); vi.spyOn(store, "person").mockReturnValue({ local: false }); expect(await somebodyHere()).toBe(true); expect((await indexedDB.databases())[0].version).toBe(7);
  });
});
