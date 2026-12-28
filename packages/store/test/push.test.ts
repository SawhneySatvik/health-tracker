import { createHash } from "node:crypto";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { ARJUN, as, database, MEENA, refusal, type Who } from "./database.ts";

let db: PGlite;
beforeAll(async () => { db = await database(); });
beforeEach(async () => { noon(28); await db.exec("delete from private.pairs; delete from private.push_addresses; delete from private.push_people; delete from public.consents"); for (const p of [MEENA, ARJUN]) await agree(p); });
afterEach(() => { vi.useRealTimers(); });
const at = (time: string) => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(time)); };
/** A clock in India, in December 2026. */
const india = (day: number, time: string) => at(new Date(Date.parse(`2026-12-${String(day).padStart(2, "0")}T${time}:00+05:30`)).toISOString()), noon = (day: number) => india(day, "12:00");
const agree = (p: string) => db.query("insert into public.consents (person_id, what, words_version) values ($1, 'health', '1')", [p]);
const ask = <T,>(who: Who, name: string, args: Record<string, unknown> = {}) => as(db, who, async (tx) => (await tx.query<{ a: T }>(`select public.${name}(${Object.keys(args).map((k, i) => `${k} => $${i + 1}`).join()}) a`, Object.values(args).map((v) => (v && typeof v === "object" && !(Array.isArray(v) && typeof v[0] !== "object") ? JSON.stringify(v) : v)))).rows[0].a, true);

const codeOf = (t: string) => createHash("sha256").update(t).digest("hex"), INVITE = codeOf("invitation"), /** The key of the friend's device, from the yes on. */ LINK = codeOf("link"), KEYS = { p256dh: "p".repeat(87), auth: "a".repeat(22) }, place = (n: string) => `https://fcm.googleapis.com/fcm/send/${n}`;
interface Message { address: string; kind: string; key: string; endpoint: string; language: string; link: boolean; name: string | null; what: string | null; seconds: number }
const on = (n: string, kinds: string[], p = MEENA, more = {}) => ask({ id: p }, "push_on", { endpoint: place(n), ...KEYS, kinds, language: "hi", zone: "Asia/Kolkata", ...more });
const linkOn = (n: string, kinds: string[], more = {}) => ask<{ kinds?: string[]; no?: string } | null>("server", "link_push_on", { link: LINK, endpoint: place(n), ...KEYS, kinds, language: "ta", zone: "Asia/Kolkata", ...more });
const due = (on_time = false) => ask<Message[]>("server", "push_due", { on_time }), kinds = async (on_time = false) => (await due(on_time)).map((m) => m.kind).sort();
const said = (n: string, how: string, m: Message) => ask("server", "push_done", { results: [{ address: m.address, kind: m.kind, key: m.key, how }] });
const days = (o: Record<string, "moved" | "rest">) => Object.entries(o).map(([d, what]) => ({ day: `2026-12-${d}`, what }));
const moved = (o: Record<string, "moved" | "rest">, p = MEENA) => ask({ id: p }, "push_days", { days: days(o) });
const times = (workout: { at: string; days: number[] } | null, medicine: string[] = []) => ask({ id: MEENA }, "push_times", { workout, medicine }), hold = (how: string, p = MEENA) => ask({ id: p }, "push_hold", { how });
async function pair(quiet_ok = true) { await ask({ id: MEENA }, "invite_buddy", { link: INVITE, me: "Meena", other: "Ravi", shows: [], quiet_ok, language: "hi", zone: "Asia/Kolkata" }); await ask("server", "link_yes", { link: INVITE, key: LINK, name: null, zone: "Asia/Kolkata" }); }
const fromBuddy = async (what = "go") => (await ask<{ sent: string }>("server", "link_nudge", { link: LINK, what })).sent, fromMeena = async (what = "thanks") => (await ask<{ id: string }>({ id: MEENA }, "nudge_buddy", { what })).id;
const push = (nudge: string) => ask<Message[]>("server", "push_nudge", { nudge });
const all = async (table: string) => (await db.query<Record<string, unknown>>(`select * from private.${table}`)).rows;

describe("an address", () => {
  it("is kept with its switches, changed by coming again, and gone with the last one", async () => {
    await on("a", ["nudge"]); await on("a", ["nudge", "back"]); const look = (n?: string) => ask<{ kinds: string[]; workout: unknown; medicine: string[] }>({ id: MEENA }, "push_look", n ? { endpoint: place(n) } : {});
    expect(await look("a")).toEqual({ kinds: ["nudge", "back"], workout: null, medicine: [] }); expect((await look("b")).kinds).toEqual([]); expect(await all("push_addresses")).toHaveLength(1);
    await times({ at: "18:30", days: [1, 3, 3] }, ["21:00", "08:00", "21:00"]); expect(await look()).toMatchObject({ workout: { at: "18:30", days: [1, 3] }, medicine: ["08:00", "21:00"] }); await times(null); expect(await look()).toMatchObject({ workout: null, medicine: [] });
    await ask({ id: ARJUN }, "push_off", { endpoint: place("a") }); expect(await all("push_addresses")).toHaveLength(1); await ask({ id: MEENA }, "push_off", { endpoint: place("a") }); expect(await all("push_addresses")).toEqual([]); expect(await all("push_people")).toEqual([]);
    await times({ at: "18:30", days: [1] }, ["08:00"]); expect(await all("push_people")).toEqual([]); // Nobody to remind, so nothing is kept.
  });
  it("belongs to whoever signed in on that browser last, five for each person and two for a link", async () => {
    await on("a", ["nudge"]); await on("a", ["nudge"], ARJUN); expect((await all("push_addresses")).map((a) => a.person)).toEqual([ARJUN]);
    for (const n of "bcdefg") { vi.setSystemTime(Date.now() + 1000); await on(n, ["nudge"]); } expect((await all("push_addresses")).filter((a) => a.person === MEENA).map((a) => a.endpoint).sort()).toEqual([..."cdefg"].map(place));
    await pair(); for (const n of "xyz") { vi.setSystemTime(Date.now() + 1000); expect(await linkOn(n, ["nudge"])).toEqual({ kinds: ["nudge"] }); } expect((await all("push_addresses")).filter((a) => a.pair).map((a) => a.endpoint).sort()).toEqual([..."yz"].map(place));
  });
  it("needs the yes for what says something about themself, and taking that back takes all of it", async () => {
    await db.exec("delete from public.consents"); expect(await refusal(on("a", ["nudge"], ARJUN))).toBe("ok"); for (const k of ["workout", "medicine", "back"]) expect(await refusal(on("a", ["nudge", k], ARJUN))).toBe("TA001");
    expect(await refusal(ask({ id: ARJUN }, "push_times", { workout: null, medicine: ["08:00"] }))).toBe("TA001"); expect(await refusal(moved({ 28: "moved" }, ARJUN))).toBe("TA001");
    await agree(ARJUN); await on("a", ["back"], ARJUN); await as(db, { id: ARJUN }, (tx) => tx.query("update public.consents set withdrawn_at = now() where what = 'health'"), true); expect(await all("push_addresses")).toEqual([]); expect(await all("push_people")).toEqual([]);
  });
  it("of a link: only two kinds, only after the yes, and gone when it stops or a friend takes it with an account", async () => {
    await ask({ id: MEENA }, "invite_buddy", { link: INVITE, me: "Meena", other: null, shows: [], quiet_ok: true, language: "hi", zone: "Asia/Kolkata" }); expect(await linkOn("x", ["nudge"], { link: INVITE })).toEqual({ no: "none" }); await ask("server", "link_yes", { link: INVITE, key: LINK, name: null, zone: "x" });
    expect(await refusal(linkOn("x", ["back"]))).toBe("23514"); await linkOn("x", ["nudge", "quiet"]); expect(await ask("server", "link_push", { link: LINK, endpoint: place("x") })).toEqual({ kinds: ["nudge", "quiet"] }); expect(await ask("server", "link_push", { link: LINK, endpoint: place("x"), off: true })).toEqual({ kinds: [] });
    for (const link of ["", "0".repeat(64), INVITE]) { expect(await ask("server", "link_push", { link })).toBeNull(); expect(await linkOn("x", ["nudge"], { link })).toBeNull(); }
    await linkOn("x", ["nudge"]); await ask({ id: MEENA }, "new_buddy_link", { link: codeOf("again") }); expect(await all("push_addresses")).toEqual([]); await ask({ id: ARJUN }, "take_invitation", { link: codeOf("again"), me: "Arjun", shares: false, shows: [], quiet_ok: false, zone: "Asia/Kolkata" }); expect(await all("push_addresses")).toEqual([]);
    await ask({ id: MEENA }, "stop_buddy"); await pair(); await linkOn("x", ["nudge"]); await ask("server", "link_stop", { link: LINK }); expect(await all("push_addresses")).toEqual([]);
  });
});

describe("a nudge", () => {
  it("goes out at once to whoever wants it, once, with the first name, and never to the one who sent it", async () => {
    await pair(); await on("a", ["nudge"]); await on("b", ["nudge"], MEENA, { language: "en" }); await on("c", ["back"]); await linkOn("x", ["nudge"]); const n = await fromBuddy("proud"), out = await push(n);
    expect(out.map((m) => [m.endpoint, m.language, m.link, m.name, m.what]).sort()).toEqual([[place("a"), "hi", false, "Ravi", "proud"], [place("b"), "en", false, "Ravi", "proud"]]); expect(out[0].seconds).toBe(7200);
    expect(await push(n)).toEqual([]); expect(await due()).toEqual([]); expect(await push(await fromMeena())).toMatchObject([{ endpoint: place("x"), language: "ta", link: true, name: "Meena", what: "thanks" }]);
  });
  it("is claimed by one of twenty who send at the same moment", async () => { await pair(); await on("a", ["nudge"]); const n = await fromBuddy(); expect((await Promise.all(Array.from({ length: 20 }, () => push(n)))).flat()).toHaveLength(1); });
  it("waits at night, and the morning says only the newest", async () => {
    await pair(); await on("a", ["nudge"]); india(28, "21:00"); const first = await fromBuddy("go"); expect(await push(first)).toEqual([]); india(28, "23:30"); expect(await push(await fromBuddy("proud"))).toEqual([]); india(29, "07:59"); expect(await due()).toEqual([]);
    india(29, "08:35"); expect(await due()).toMatchObject([{ kind: "nudge", what: "proud" }]); expect(await due()).toEqual([]); expect(await push(first)).toEqual([]);
  });
  it("that was seen in the app meanwhile, or is two days old, isn't sent any more", async () => {
    await pair(); await on("a", ["nudge"]); india(28, "22:00"); const n = await fromBuddy(); await ask({ id: MEENA }, "saw_nudges", { ids: [n] }); india(29, "09:00"); expect(await due()).toEqual([]);
    india(29, "22:00"); await fromBuddy(); india(31, "11:00"); expect(await due()).toEqual([]);
  });
});

describe("quiet days", () => {
  it("are told to a buddy who asked for it, once for each spell, by day, and with nothing but the first name", async () => {
    await pair(); await linkOn("x", ["quiet"]); await linkOn("y", ["nudge"]); at("2027-01-01T06:30:00Z"); expect(await due()).toMatchObject([{ kind: "quiet", endpoint: place("x"), name: "Meena", what: null }]); expect(await due()).toEqual([]);
    at("2027-01-03T06:30:00Z"); expect(await due()).toEqual([]); await ask({ id: MEENA }, "show_buddy", { news: { days: [{ day: "2027-01-03", what: "moved" }], zone: "Asia/Kolkata" } });
    at("2027-01-06T06:30:00Z"); expect(await due()).toEqual([]); at("2027-01-07T16:00:00Z"); expect(await due()).toEqual([]); at("2027-01-08T03:30:00Z"); expect(await kinds()).toEqual(["quiet"]);
  });
  it("are told to nobody when the person said no, or changed their mind", async () => {
    await pair(false); await linkOn("x", ["quiet"]); at("2027-01-01T06:30:00Z"); expect(await due()).toEqual([]);
    await ask({ id: MEENA }, "change_buddy", { changes: { quiet_ok: true } }); await ask({ id: MEENA }, "change_buddy", { changes: { quiet_ok: false } }); expect(await due()).toEqual([]);
  });
  it("one message to the person themself, then none until they move, with or without a buddy", async () => {
    noon(10); await on("a", ["back"]); noon(13); expect(await due()).toEqual([]); noon(14); expect(await due()).toMatchObject([{ kind: "back", name: null, what: null }]); for (const d of [14, 15, 18, 24, 28]) { noon(d); expect(await due(), String(d)).toEqual([]); }
    await moved({ 28: "moved" }); noon(31); expect(await due()).toEqual([]); at("2027-01-01T06:30:00Z"); expect(await kinds()).toEqual(["back"]);
  });
  it("a rest day isn't one of them", async () => { noon(10); await on("a", ["back"]); await moved({ 10: "moved", 11: "rest", 13: "rest" }); noon(14); expect(await due()).toEqual([]); noon(15); expect(await due()).toEqual([]); noon(16); expect(await kinds()).toEqual(["back"]); }); // 12, 14 and 15
});

describe("workouts and medicines", () => {
  const setUp = async () => { noon(26); await on("a", ["workout", "medicine"]); await moved({ 27: "moved" }); await times({ at: "18:30", days: [1, 3] }, ["08:00", "23:55"]); noon(28); }; // The 28th is a Monday.
  it("come at their time, once, and never late: only while somebody calls every minute", async () => {
    await setUp(); india(28, "18:29"); expect(await kinds(true)).toEqual([]); india(28, "18:30"); expect(await kinds()).toEqual([]); const [m] = await due(true); expect(m).toMatchObject({ kind: "workout", key: "2026-12-28 18:30", name: null, what: null, seconds: 1800 }); expect(await due(true)).toEqual([]);
    india(28, "18:31"); expect(await due(true)).toEqual([]); india(30, "18:41"); expect(await due(true)).toEqual([]);
  });
  it("also on the very day it was switched on", async () => { await on("a", ["workout"]); await times({ at: "18:30", days: [1] }); india(28, "18:30"); expect(await kinds(true)).toEqual(["workout"]); });
  it("only on days with a workout, and not once they have moved, or on a day of rest", async () => {
    await setUp(); india(29, "18:30"); expect(await due(true)).toEqual([]); india(30, "18:30"); await moved({ 27: "moved", 30: "moved" }); expect(await due(true)).toEqual([]); await moved({ 27: "moved", 30: "rest" }); expect(await due(true)).toEqual([]);
  });
  it("no workout is announced at night, and none after three quiet days", async () => {
    await setUp(); expect(await refusal(times({ at: "06:30", days: [1] }))).toBe("23514"); expect(await refusal(times({ at: "21:00", days: [1] }))).toBe("23514"); await times({ at: "18:30", days: [0, 1, 2, 3, 4, 5, 6] }); await moved({ 27: "moved" });
    india(30, "18:30"); expect(await kinds(true)).toEqual(["workout"]); india(31, "18:30"); expect(await due(true)).toEqual([]);
  });
  it("a medicine comes at night too, over midnight, after quiet days and during a hold, and says no name", async () => {
    await setUp(); await hold("until_moved"); india(28, "23:55"); const [m] = await due(true); expect(m).toMatchObject({ kind: "medicine", key: "2026-12-28 23:55", name: null, what: null, seconds: 900 }); india(29, "00:02"); expect(await due(true)).toEqual([]);
    india(30, "00:02"); expect(await due(true)).toMatchObject([{ key: "2026-12-29 23:55" }]); at("2027-01-15T02:33:00Z"); expect(await kinds(true)).toEqual(["medicine"]);
  });
  it("is claimed by one of ten rounds at the same moment", async () => { await setUp(); india(28, "18:30"); expect((await Promise.all(Array.from({ length: 10 }, () => due(true)))).flat()).toHaveLength(1); });
  it("goes by the clock where they are", async () => { await on("a", ["medicine"], MEENA, { zone: "America/New_York" }); await times(null, ["08:00"]); india(28, "08:00"); expect(await due(true)).toEqual([]); at("2026-12-28T13:00:00Z"); expect(await kinds(true)).toEqual(["medicine"]); });
});

describe("quiet for today", () => {
  it("holds everything but medicines until 4 in the morning, and the buddy sees nothing of it", async () => {
    await pair(); await on("a", ["nudge", "workout", "back"]); await times({ at: "18:30", days: [1, 2] }); const before = await ask("server", "link_look", { link: LINK }); await hold("today"); expect(await ask("server", "link_look", { link: LINK })).toEqual(before);
    expect(await push(await fromBuddy())).toEqual([]); india(28, "18:30"); expect(await due(true)).toEqual([]); india(29, "08:30"); expect(await kinds(true)).toEqual(["nudge"]); india(29, "18:30"); expect(await kinds(true)).toEqual(["workout"]);
  });
  it("until they have moved: no word about moving, also not on the days after, and the movement of that same morning doesn't count", async () => {
    await on("a", ["nudge", "workout", "back"]); await times({ at: "18:30", days: [0, 1, 2, 3, 4, 5, 6] }); await moved({ 28: "moved" }); await hold("until_moved"); await moved({ 28: "moved" });
    for (const d of [28, 29, 30, 31]) { india(d, "18:30"); expect(await due(true), String(d)).toEqual([]); } at("2027-01-02T13:00:00Z"); expect(await due(true)).toEqual([]);
    await moved({ 30: "moved", 31: "moved" }); at("2027-01-01T13:00:00Z"); expect(await kinds(true)).toEqual(["workout"]);
  });
  it("until they have moved, the buddy's lines about moving wait too, and the others come", async () => {
    await pair(); await on("a", ["nudge"]); await hold("until_moved"); await fromBuddy("go"); india(29, "09:00"); expect(await due()).toEqual([]);
    expect(await push(await fromBuddy("kind"))).toEqual([]); expect(await push(await fromBuddy("here"))).toMatchObject([{ what: "here" }]); expect(await due()).toEqual([]);
    await moved({ 29: "moved" }); expect(await push(await fromBuddy("go"))).toMatchObject([{ what: "go" }]);
  });
  it("counts on every device: also one that is switched on later, and after switching off and on again", async () => {
    await pair(); await hold("until_moved"); expect(await all("push_people")).toMatchObject([{ workout_at: null, medicine_at: [] }]); await times(null, ["08:00"]); expect(await all("push_people")).toMatchObject([{ medicine_at: [] }]);
    await on("b", ["nudge", "workout"]); await times({ at: "18:30", days: [0, 1, 2, 3, 4, 5, 6] }); expect(await push(await fromBuddy("proud"))).toEqual([]); india(29, "18:30"); expect(await kinds(true)).toEqual(["nudge"]);
    await ask({ id: MEENA }, "push_off", { endpoint: place("b") }); expect(await all("push_people")).toMatchObject([{ workout_at: null, still_since: expect.anything() }]); await on("b", ["workout"]); await times({ at: "18:30", days: [0, 1, 2, 3, 4, 5, 6] }); india(30, "18:30"); expect(await due(true)).toEqual([]);
    await moved({ 30: "moved" }); india(31, "18:30"); expect(await kinds(true)).toEqual(["workout"]);
  });
  it("is written down only with a yes for health data, and forgotten a month later", async () => {
    await db.exec("delete from public.consents"); await hold("until_moved"); expect(await all("push_people")).toEqual([]); await agree(MEENA); await hold("until_moved"); expect(await all("push_people")).toHaveLength(1);
    at("2027-02-02T06:30:00Z"); await db.exec("select private.forget_old_visitors()"); expect(await all("push_people")).toEqual([]);
  });
  it("counts a movement as moved again only for as long as it stands: taken back, the quiet is there again", async () => {
    await on("a", ["workout"]); await times({ at: "18:30", days: [0, 1, 2, 3, 4, 5, 6] }); await hold("until_moved"); india(29, "09:00"); await moved({ 29: "moved" }); india(30, "18:30"); expect(await kinds(true)).toEqual(["workout"]);
    await moved({}); india(31, "18:30"); expect(await due(true)).toEqual([]); await moved({ 31: "moved" }); at("2027-01-01T13:00:00Z"); expect(await kinds(true)).toEqual(["workout"]);
  });
  it("and one of long ago still counts when the device doesn't list it any more, until the whole hold goes", async () => {
    await on("a", ["workout"]); await times({ at: "18:30", days: [0, 1, 2, 3, 4, 5, 6] }); await hold("until_moved"); india(29, "09:00"); await moved({ 29: "moved" });
    at("2027-01-09T06:00:00Z"); await moved({}); expect(await all("push_people")).toMatchObject([{ still_since: expect.anything(), moved_again: expect.anything() }]);
    // tidying goes by the real clock
    await db.exec("update private.push_people set moved_again = current_date - 59; select private.tidy_pairs()"); expect((await all("push_people"))[0].moved_again).not.toBeNull();
    await db.exec("update private.push_people set moved_again = current_date - 61; select private.tidy_pairs()"); expect(await all("push_people")).toMatchObject([{ still_since: null, moved_again: null }]);
  });
  it("of a sign just before 4 in the morning lasts 8 hours all the same", async () => {
    await pair(); await on("a", ["nudge"]); india(29, "03:50"); await hold("today"); await fromBuddy("go"); india(29, "09:00"); expect(await due()).toEqual([]); india(29, "11:49"); expect(await due()).toEqual([]); india(29, "11:51"); expect(await kinds()).toEqual(["nudge"]);
  });
  it("a nudge waits two hours for a device that is away, and never into the night", async () => {
    await pair(); await on("a", ["nudge"]); india(28, "20:00"); const [m] = await push(await fromBuddy("proud")); expect(m.seconds).toBe(3600);
  });
  it("can be taken back, and one kind of hold doesn't undo the other", async () => {
    await on("a", ["workout"]); await times({ at: "18:30", days: [1, 2] }); await hold("until_moved"); await hold("today"); india(29, "18:30"); expect(await due(true)).toEqual([]); await hold("off"); expect(await kinds(true)).toEqual(["workout"]);
  });
});

describe("what became of it", () => {
  it("a place where nobody lives is removed, a refusal gives the claim back, and no answer counts as sent", async () => {
    await pair(); await on("a", ["nudge"]); india(28, "22:00"); await fromBuddy(); india(29, "09:00"); let [m] = await due(); await said("a", "no", m); [m] = await due(); expect(m.kind).toBe("nudge"); await said("a", "lost", m); expect(await due()).toEqual([]);
    expect((await all("push_addresses"))[0].fails).toBe(2); await said("a", "sent", m); expect((await all("push_addresses"))[0].fails).toBe(0); for (let i = 0; i < 20; i++) await said("a", "no", m); expect(await all("push_addresses")).toEqual([]);
    await on("a", ["nudge"]); [m] = await push(await fromBuddy()); await said("a", "gone", m); expect(await all("push_addresses")).toEqual([]); expect(await all("push_sent")).toEqual([]);
  });
  it("the night forgets what was sent a month ago; deleting everything leaves nothing; the download says what is on, and not the keys", async () => {
    await on("a", ["nudge", "medicine"]); await times(null, ["08:00"]); const { x } = await as(db, { id: MEENA }, async (tx) => (await tx.query<{ x: Record<string, unknown[]> }>("select public.everything() as x")).rows[0]);
    expect(x.notifications).toMatchObject([{ kinds: ["nudge", "medicine"], language: "hi" }]); expect(x.notifications_when).toMatchObject([{ medicine_at: ["08:00"], workout_at: null }]); expect(JSON.stringify(x)).not.toMatch(/ppppp|aaaaa|fcm/);
    india(28, "08:00"); await due(true); expect(await all("push_sent")).toHaveLength(1); at("2027-01-28T06:30:00Z"); await db.exec("select private.forget_old_visitors()"); expect(await all("push_sent")).toEqual([]);
    await as(db, { id: MEENA }, (tx) => tx.query("select public.delete_everything()"), true); expect(await all("push_addresses")).toEqual([]); expect(await all("push_people")).toEqual([]); await db.query("insert into auth.users (id) values ($1)", [MEENA]);
  });
});
