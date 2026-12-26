import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { sharedLimits, type Caps } from "../src/limits.ts";
import { ARJUN, as, database, MEENA, refusal } from "./database.ts";

const CAPS: Caps = { total: 800, perDay: { public: 60, building: 150 }, perVisitor: 10, talk: { guest: 600, signedIn: 1500 } };
const guest = { visitor: "v1" }, member = { visitor: "v2", signedIn: true }, script = { visitor: "owner", purse: "building" as const };
const cost = (credits: number, seconds = 0) => ({ credits, seconds });

let db: PGlite;
beforeAll(async () => { db = await database(); });
beforeEach(async () => { await db.exec("delete from private.call_counts; delete from private.call_holds; delete from private.call_places; insert into private.call_counts (scope, name, day) values ('all', '', '-infinity')"); });
afterEach(() => { vi.useRealTimers(); });

class Reached extends Error { constructor(readonly limit: string) { super(limit); } }
const limits = (over: Partial<Caps> = {}, bucket = { burst: 2, perMinute: 60 }) => sharedLimits({
  caps: { ...CAPS, ...over }, bucket: () => bucket, refuse: (limit) => new Reached(limit),
  // As the server would: its own role, and each argument by name.
  ask: (name, args) => as(db, "server", async (tx) => (await tx.query<{ out: unknown }>(`select public.${name}(${Object.keys(args).map((k, i) => `${k} => $${i + 1}`).join()}) as out`, Object.values(args))).rows[0].out, true),
});
const limit = (p: Promise<unknown>) => p.then(() => "ok", (e) => (e instanceof Reached ? e.limit : `broken: ${e}`));

describe("the budget in the database, held to the same tests as the router's own", () => {
  it("50 calls at once can't pass the cap for one visitor, for the day, or for good", async () => {
    const all = async (b: ReturnType<typeof limits>, who: (i: number) => string) => (await Promise.all(Array.from({ length: 50 }, (_, i) => limit(b.reserve({ visitor: who(i) }, cost(1)))))).reduce<Record<string, number>>((n, r) => ({ ...n, [r]: (n[r] ?? 0) + 1 }), {});
    expect(await all(limits(), () => "one")).toEqual({ ok: 10, visitor: 40 });
    expect(await all(limits({ perDay: { public: 30, building: 0 } }), (i) => `v${i}`)).toEqual({ ok: 20, day: 30 });
    expect(await all(limits({ total: 45 }), (i) => `w${i}`)).toEqual({ ok: 15, all: 35 });
    expect((await limits().spent()).total).toBe(45);
  });
  it("corrects the money to the real cost, once", async () => {
    const b = limits(), h = await b.reserve(guest, cost(5, 30));
    expect(h).toMatchObject({ purse: "public", visitor: "v1", credits: 5, seconds: 30, id: expect.any(String), day: expect.stringMatching(/^\d{4}-\d\d-\d\d$/) });
    expect(await b.spent("v1")).toEqual({ total: 5, today: { public: 5, building: 0 }, mine: { credits: 5, seconds: 30 } });
    await b.settle(h, cost(1, 12)); await b.settle(h, cost(1, 12)); await b.refund(h);
    expect(await b.spent("v1")).toEqual({ total: 1, today: { public: 1, building: 0 }, mine: { credits: 1, seconds: 12 } });
  });
  it("gives everything back on a refund", async () => {
    const b = limits();
    await b.refund(await b.reserve(guest, cost(5, 30)));
    expect(await b.spent("v1")).toEqual({ total: 0, today: { public: 0, building: 0 }, mine: { credits: 0, seconds: 0 } });
  });
  it("says which limit was reached", async () => {
    const b = limits({ total: 70 });
    await b.reserve(guest, cost(10));
    expect(await limit(b.reserve(guest, cost(1)))).toBe("visitor");
    for (let i = 0; i < 5; i++) await b.reserve({ visitor: `x${i}` }, cost(10));
    expect(await limit(b.reserve({ visitor: "y" }, cost(1)))).toBe("day");
    await b.reserve(script, cost(10));
    expect(await limit(b.reserve(script, cost(1)))).toBe("all");
  });
  it("counts talk in seconds: 10 minutes for a guest, 25 signed in, no such limit while building", async () => {
    const b = limits();
    await b.reserve(guest, cost(0, 600));
    expect(await limit(b.reserve(guest, cost(0, 1)))).toBe("visitor");
    expect(await limit(b.reserve(guest, cost(0, 0)))).toBe("ok");
    await b.reserve(member, cost(0, 1500));
    expect(await limit(b.reserve(member, cost(0, 1)))).toBe("visitor");
    expect(await limit(b.reserve(script, cost(0, 9000)))).toBe("ok");
  });
  it("starts the day again at midnight in India, but never the total", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-26T18:00:00Z") });
    const b = limits(), late = await b.reserve(guest, cost(10, 600));
    expect(late.day).toBe("2026-12-26");
    expect(await limit(b.reserve(guest, cost(1)))).toBe("visitor");
    vi.setSystemTime(new Date("2026-12-26T18:31:00Z")); // 00:01 in India
    await b.reserve(guest, cost(2, 5));
    await b.settle(late, cost(4, 100));
    expect(await b.spent("v1")).toEqual({ total: 6, today: { public: 2, building: 0 }, mine: { credits: 2, seconds: 5 } });
  });
  it("lets nothing through on a broken number or a missing cap", async () => {
    const b = limits();
    expect(await limit(b.reserve(guest, cost(NaN)))).toMatch(/^broken/);
    expect(await limit(b.reserve(guest, cost(-1)))).toMatch(/^broken/);
    await b.settle(await b.reserve(guest, cost(3, 9)), cost(NaN, 1));
    expect((await b.spent("v1")).mine).toEqual({ credits: 3, seconds: 9 });
    expect(await limit(limits({ total: undefined }).reserve(guest, cost(1)))).toBe("all");
    expect(await limit(limits({ perDay: {} as Caps["perDay"] }).reserve(guest, cost(1)))).toBe("day");
    expect(await limit(limits({ talk: {} as Caps["talk"] }).reserve(guest, cost(0, 1)))).toBe("visitor");
  });
  it("sends nothing if the row that counts everything is gone", async () => {
    await db.exec("delete from private.call_counts");
    expect(await limit(limits().reserve(guest, cost(1)))).toMatch(/^broken/);
  });
});

describe("places in the queue", () => {
  it("hands out what the bucket holds, then makes callers wait, then says no", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-26T10:00:00Z") });
    const l = limits();
    expect(await Promise.all([1, 2, 3, 4, 5].map(() => l.take("tts", 2500)))).toEqual([0, 0, 1000, 2000, null]);
    expect(await l.take("stt", 0)).toBe(0); // Another limit has its own bucket.
    vi.setSystemTime(new Date("2026-12-26T10:00:03Z"));
    expect(await l.take("tts", 0)).toBe(0);
    expect(await l.take("tts", 0)).toBeNull();
  });
  it("never lets a minute pass its share, and a clock that jumps back gives nothing away", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-26T10:00:00Z") });
    const l = limits({}, { burst: 5, perMinute: 35 });
    let through = 0;
    for (let s = 0; s < 60; s++) { vi.setSystemTime(new Date(Date.UTC(2026, 11, 26, 10, 0, s))); while ((await l.take("tts", 0)) !== null) through++; }
    expect(through).toBeLessThanOrEqual(40);
    expect(through).toBeGreaterThanOrEqual(38);
    vi.setSystemTime(new Date("2026-12-26T09:00:00Z"));
    expect(await l.take("tts", 0)).toBeNull();
  });
  it("stops on a limit it can't read", async () => {
    await expect(limits({}, { burst: NaN, perMinute: 60 }).take("tts", 0)).rejects.toThrow();
    await expect(limits({}, { burst: 1, perMinute: 0 }).take("tts", 0)).rejects.toThrow();
  });
});

describe("who may ask", () => {
  it("only our server can reserve, settle, look or take a place", async () => {
    const asks = ["reserve_call('v', 'public', false, 1, 1, '{}')", "settle_call(gen_random_uuid(), 0, 0)", "spent_on_calls('v')", "take_place('tts', 0, 1, 1)", "wipe_old_words()"];
    for (const ask of asks) for (const who of [{ id: MEENA }, { id: ARJUN, guest: true }, "nobody"] as const) expect(await refusal(as(db, who, (tx) => tx.query(`select public.${ask}`))), ask).toBe("42501");
  });
});
