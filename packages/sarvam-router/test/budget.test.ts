import { existsSync, mkdtempSync, readFileSync, writeFileSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { capsFrom, CAPS, FileBudget, MemoryBudget, whyResting, type Caller, type Caps } from "../src/index.ts";

const guest: Caller = { visitor: "v1" }, member: Caller = { visitor: "v2", signedIn: true }, script: Caller = { visitor: "owner", purse: "building" };
const cost = (credits: number, seconds = 0) => ({ credits, seconds });
const caps = (over: Partial<Caps> = {}): Caps => ({ ...CAPS, ...over });
const limit = (p: Promise<unknown>) => p.then(() => "ok", whyResting);
const file = () => join(mkdtempSync(join(tmpdir(), "budget-")), "l.json");

describe("the budget", () => {
  it("starts from the figures in the architecture", () => {
    expect(CAPS).toEqual({ total: 800, perDay: { public: 60, building: 150 }, perVisitor: 10, talk: { guest: 600, signedIn: 1500 } });
  });
  it("holds the cap when calls arrive together", async () => {
    const b = new MemoryBudget(caps({ total: 10, perVisitor: 100 }));
    const all = await Promise.allSettled(Array.from({ length: 12 }, (_, i) => b.reserve({ visitor: `v${i}` }, cost(1))));
    expect(all.filter((x) => x.status === "fulfilled")).toHaveLength(10);
  });
  it("corrects the money to the real cost, once", async () => {
    const b = new MemoryBudget();
    const h = await b.reserve(guest, cost(5, 30));
    expect(await b.spent("v1")).toEqual({ total: 5, today: { public: 5, building: 0 }, mine: { credits: 5, seconds: 30 } });
    await b.settle(h, cost(1, 12));
    await b.settle(h, cost(1, 12));
    await b.refund(h);
    expect(await b.spent("v1")).toEqual({ total: 1, today: { public: 1, building: 0 }, mine: { credits: 1, seconds: 12 } });
  });
  it("gives everything back on a refund", async () => {
    const b = new MemoryBudget();
    await b.refund(await b.reserve(guest, cost(5, 30)));
    expect(await b.spent("v1")).toEqual({ total: 0, today: { public: 0, building: 0 }, mine: { credits: 0, seconds: 0 } });
  });
  it("says which limit was reached", async () => {
    const b = new MemoryBudget(caps({ total: 70, perVisitor: 10 }));
    await b.reserve(guest, cost(10));
    expect(await limit(b.reserve(guest, cost(1)))).toBe("visitor");
    for (let i = 0; i < 5; i++) await b.reserve({ visitor: `x${i}` }, cost(10));
    expect(await limit(b.reserve({ visitor: "y" }, cost(1)))).toBe("day");
    await b.reserve(script, cost(10));
    expect(await limit(b.reserve(script, cost(1)))).toBe("all");
  });
  it("keeps the public and the building purse apart by day, and together for good", async () => {
    const b = new MemoryBudget(caps({ perDay: { public: 5, building: 20 } }));
    await b.reserve(script, cost(20));
    expect(await limit(b.reserve(script, cost(1)))).toBe("day");
    await b.reserve(guest, cost(5));
    expect(await b.spent()).toMatchObject({ total: 25, today: { public: 5, building: 20 } });
  });
  it("counts talk in seconds: 10 minutes for a guest, 25 signed in, no such limit while building", async () => {
    const b = new MemoryBudget();
    await b.reserve(guest, cost(0, 600));
    expect(await limit(b.reserve(guest, cost(0, 1)))).toBe("visitor");
    expect(await limit(b.reserve(guest, cost(0, 0)))).toBe("ok");
    await b.reserve(member, cost(0, 1500));
    expect(await limit(b.reserve(member, cost(0, 1)))).toBe("visitor");
    expect(await limit(b.reserve(script, cost(0, 9000)))).toBe("ok");
  });
  it("starts the day again at midnight in India, but never the total", async () => {
    let d = new Date("2026-12-26T18:00:00Z");
    const b = new MemoryBudget(CAPS, () => d);
    const late = await b.reserve(guest, cost(10, 600));
    expect(await limit(b.reserve(guest, cost(1)))).toBe("visitor");
    d = new Date("2026-12-26T18:31:00Z"); // 00:01 in India
    await b.reserve(guest, cost(2, 5));
    await b.settle(late, cost(4, 100));
    expect(await b.spent("v1")).toEqual({ total: 6, today: { public: 2, building: 0 }, mine: { credits: 2, seconds: 5 } });
  });
  it("never lets a broken number through, because nothing is larger than NaN", async () => {
    const b = new MemoryBudget();
    await expect(b.reserve(guest, cost(NaN))).rejects.toThrow();
    await expect(b.reserve(guest, cost(-1))).rejects.toThrow();
    await b.settle(await b.reserve(guest, cost(3, 9)), cost(NaN, 1));
    expect((await b.spent("v1")).mine).toEqual({ credits: 3, seconds: 9 });
  });
});

describe("the budget in a file", () => {
  it("remembers after a restart, and refuses a damaged book", async () => {
    const path = file(), b = new FileBudget(path);
    await b.settle(await b.reserve(guest, cost(5)), cost(4));
    expect((await new FileBudget(path).spent("v1")).mine.credits).toBe(4);
    writeFileSync(path, "{");
    expect(() => new FileBudget(path)).toThrow();
    expect(readFileSync(path, "utf8")).toBe("{");
    writeFileSync(path, '{"total":null}');
    expect(() => new FileBudget(path)).toThrow();
  });
  it("reads the older book and loses nothing", async () => {
    const path = file(), d = new Date("2026-12-26T10:00:00Z");
    writeFileSync(path, JSON.stringify({ total: 12.5, day: "2026-12-26", today: 2, visitors: { owner: 2 } }));
    expect(await new FileBudget(path, CAPS, () => d).spent("owner")).toEqual({ total: 12.5, today: { public: 0, building: 2 }, mine: { credits: 2, seconds: 0 } });
  });
  it("goes on when a program stopped while it held the book", async () => {
    const path = file(), b = new FileBudget(path), old = new Date(Date.now() - 5_000);
    writeFileSync(`${path}.lock`, ""); utimesSync(`${path}.lock`, old, old);
    await b.reserve(guest, cost(2));
    expect((await b.spent("v1")).mine.credits).toBe(2);
    expect(existsSync(`${path}.lock`)).toBe(false);
  });
  it("sees what another program spent from the same file", async () => {
    const path = file(), site = new FileBudget(path), smoke = new FileBudget(path);
    const h = await site.reserve(guest, cost(2));
    await smoke.reserve(script, cost(3));
    await site.settle(h, cost(1));
    expect((await smoke.spent()).total).toBe(4);
  });
});

describe("caps from settings", () => {
  it("uses the defaults, and takes minutes for talk", () => {
    expect(capsFrom({})).toEqual(CAPS);
    expect(capsFrom({ TAAL_CREDITS_TOTAL: "500", TAAL_CREDITS_PUBLIC_DAY: "20", TAAL_CREDITS_BUILDING_DAY: "0", TAAL_CREDITS_VISITOR: "2.5", TAAL_TALK_GUEST_MINUTES: "3", TAAL_TALK_SIGNED_IN_MINUTES: "" }))
      .toEqual({ total: 500, perDay: { public: 20, building: 0 }, perVisitor: 2.5, talk: { guest: 180, signedIn: 1500 } });
  });
  it.each(["lots", "-1", "NaN", "Infinity"])("stops the app on %s, instead of running with no limit", (bad) => {
    expect(() => capsFrom({ TAAL_CREDITS_TOTAL: bad })).toThrow(/TAAL_CREDITS_TOTAL/);
  });
});
