import { createHash } from "node:crypto";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { ARJUN, as, database, MEENA, migrate, MIGRATIONS, refusal, uuid, type Who } from "./database.ts";

/** Meena invites. Arjun has an account too. Ravi has one as well, and is the stranger. */
const RAVI = "0198f1de-7c1a-7000-8000-00000000000c";
let db: PGlite;
beforeAll(async () => { db = await database(); await db.query("insert into auth.users (id) values ($1)", [RAVI]); });
beforeEach(async () => { at("2026-12-28T06:30:00Z"); await db.exec("delete from private.pairs; delete from public.consents; delete from public.entries; delete from public.shared"); for (const p of [MEENA, ARJUN, RAVI]) await agree(p); });
afterEach(() => { vi.useRealTimers(); });
/** The database's clock. 06:30 in London is noon in India. */
const at = (time: string) => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(time)); };
const agree = (p: string) => db.query("insert into public.consents (person_id, what, words_version) values ($1, 'health', '1')", [p]);

const ask = <T,>(who: Who, name: string, args: Record<string, unknown> = {}) => as(db, who, async (tx) => (await tx.query<{ a: T }>(`select public.${name}(${Object.keys(args).map((k, i) => `${k} => $${i + 1}`).join()}) a`, Object.values(args).map((v) => (v && typeof v === "object" && !Array.isArray(v) ? JSON.stringify(v) : v)))).rows[0].a, true);
const code = (token: string) => createHash("sha256").update(token).digest("hex"), LINK = code("meena's link"), /** What the friend's own device brings with its yes. */ KEY = code("the friend's key");
interface Shown { name: string; day: string; today: string; quiet: boolean; week?: { day: string; what: string }[]; plan?: string[]; last?: string | null; cheers?: number }
interface Between { nudges: { id: string; what: string; day: string; seen: boolean }[]; left: number; can: string[] }
type Buddy = { agreed: boolean; ended: boolean; pair: (Between & { side: string; state: string; me: string; other: string | null; app: boolean; mine: { shares: boolean; shows: string[]; quiet_ok: boolean }; seen_as: Shown | null; them: Shown | null }) | null };
type View = Between & { no?: string; state: string; from?: string; you: string | null; them: Shown; sent?: string };
const mine = (p = MEENA) => ask<Buddy>({ id: p }, "my_buddy"), pairOf = async (p = MEENA) => (await mine(p)).pair!;
const invite = (o: Record<string, unknown> = {}, p = MEENA, link = LINK) => ask<{ ok?: true; no?: string }>({ id: p }, "invite_buddy", { link, me: "Meena", other: "Arjun", shows: [], quiet_ok: false, language: "hi", zone: "Asia/Kolkata", ...o });
const look = (link = KEY) => ask<View | null>("server", "link_look", { link }), yes = (link = LINK, name: string | null = null, key = KEY) => ask<View | null>("server", "link_yes", { link, key, name, zone: "Asia/Kolkata" }), nudge = (what: string, link = KEY) => ask<View | null>("server", "link_nudge", { link, what }), stop = (link = KEY) => ask<{ state: string } | null>("server", "link_stop", { link });
const again = (link: string, p = MEENA) => ask<{ ok?: true; no?: string }>({ id: p }, "new_buddy_link", { link }), ANSWERED = { no: "answered" };
const take = (o: Record<string, unknown> = {}, p = ARJUN, link = LINK) => ask<{ ok?: true; no?: string }>({ id: p }, "take_invitation", { link, me: "Arjun", shares: false, shows: [], quiet_ok: false, zone: "Asia/Kolkata", ...o });
const days = (o: Record<string, "moved" | "rest">) => Object.entries(o).map(([d, what]) => ({ day: `2026-12-${d}`, what }));
const show = (o: Record<string, "moved" | "rest">, more: Record<string, unknown> = {}, p = MEENA) => ask<boolean>({ id: p }, "show_buddy", { news: { days: days(o), zone: "Asia/Kolkata", ...more } });
const change = (changes: Record<string, unknown>, p = MEENA) => ask<{ no?: string }>({ id: p }, "change_buddy", { changes });
const send = (what: string, p = MEENA) => ask<{ id?: string; no?: string }>({ id: p }, "nudge_buddy", { what });
const rows = async (table: string) => (await db.query<{ n: number }>(`select count(*)::int n from private.${table}`)).rows[0].n;
const emptied = async () => Object.fromEntries(await Promise.all(["pair_sides", "pair_days", "nudges", "link_uses", "old_links"].map(async (t) => [t, await rows(t)])));
const EMPTY = { pair_sides: 0, pair_days: 0, nudges: 0, link_uses: 0, old_links: 0 };

describe("an invitation", () => {
  it("shows who asks and what would be seen, with no day in it, until somebody says yes", async () => {
    expect(await mine()).toEqual({ in: true, agreed: true, pair: null, ended: false });
    expect(await invite({ shows: ["week", "last"], quiet_ok: true })).toEqual({ ok: true }); await show({ 28: "moved" }, { last: "sit_to_stand" });
    const asked = await look(LINK);
    expect(asked).toEqual({ state: "asked", from: "Meena", you: "Arjun", shows: ["week", "last"], quiet_ok: true, language: "hi", until: expect.any(String) });
    expect(await pairOf()).toMatchObject({ side: "person", state: "asked", me: "Meena", other: "Arjun", app: false, them: null, can: [], left: 3, mine: { shares: true, shows: ["week", "last"], quiet_ok: true } });
    expect(await nudge("go", LINK)).toEqual({ no: "none" }); expect(await send("go")).toEqual({ no: "none" });
    expect(await yes(LINK, "Ajju")).toMatchObject({ state: "on", you: "Ajju", them: { name: "Meena", day: "2026-12-28", today: "moved", quiet: false, week: [{ day: "2026-12-28", what: "moved" }], last: "sit_to_stand" }, can: ["go", "proud", "here", "rest", "kind"], left: 3, nudges: [] });
    expect((await yes(KEY, "Somebody else", code("one more")))!.you).toBe("Ajju"); expect(await pairOf()).toMatchObject({ state: "on", other: "Ajju", can: ["thanks", "go", "proud", "here"], them: null });
  });
  it("needs the yes for health data, and one that is taken back ends it", async () => {
    await db.exec("delete from public.consents"); expect(await refusal(invite())).toBe("TA001"); await agree(MEENA); await invite(); await yes(); await show({ 28: "moved" });
    await as(db, { id: MEENA }, (tx) => tx.query("update public.consents set withdrawn_at = now() where what = 'health'"), true);
    expect(await look()).toBeNull(); expect(await emptied()).toEqual(EMPTY); expect(await mine()).toMatchObject({ agreed: false, pair: null, ended: false });
  });
  it("ends after seven days without a yes, and 180 after one", async () => {
    await invite(); at("2027-01-04T06:29:00Z"); expect(await look(LINK)).not.toBeNull(); at("2027-01-04T06:31:00Z"); expect(await look(LINK)).toBeNull(); expect(await yes()).toBeNull(); expect(await take()).toEqual({ no: "nothing" });
    expect(await mine()).toMatchObject({ pair: null, ended: true }); expect(await emptied()).toEqual(EMPTY);
    expect(await invite({}, MEENA, code("2"))).toEqual({ ok: true }); expect((await mine()).ended).toBe(false); await yes(code("2"));
    at("2027-07-03T06:30:00Z"); expect(await look()).not.toBeNull(); at("2027-07-03T06:32:00Z"); expect(await look()).toBeNull(); expect(await look(code("2"))).toBeNull(); expect(await nudge("go")).toBeNull();
  });
  it("a new link closes the old one", async () => {
    await invite(); const NEW = code("new"); expect(await again(NEW)).toEqual({ ok: true }); expect(await look(LINK)).toBeNull(); expect(await yes()).toBeNull(); expect(await take()).toEqual({ no: "nothing" }); expect(await look(NEW)).toMatchObject({ state: "asked", from: "Meena" }); // nobody had answered it
    expect(await again(code("x"), RAVI)).toEqual({ no: "none" });
  });
  it("at most ten in a day", async () => {
    for (let i = 0; i < 10; i++) { expect(await invite({}, MEENA, code(`n${i}`))).toEqual({ ok: true }); await ask({ id: MEENA }, "stop_buddy"); }
    expect(await invite()).toEqual({ no: "enough" }); at("2026-12-29T06:31:00Z"); expect(await invite()).toEqual({ ok: true });
  });
  it("a name is letters and nothing else, in every script, and the days table takes only two words", async () => {
    for (const me of ["<b>Meena", "Meena 9", "http://x", "a@b", "", " Meena", "...", "x".repeat(61), "Mee\u200bna", "😀", "You look fat", "'-.", "Meena\n", "I want  to"]) expect(await refusal(invite({ me })), me).toBe("23514");
    for (const me of ["Meena", "J. R.-D", "D'Souza", "José-María O'Neill", "José", "मीना", "মীনা", "வெங்கட்", "మీనా", "मीनाक्षी", "મીના", "ಮೀನಾ", "മീനാക്ഷി", "ମୀନା", "ਮੀਨਾ", "వెంకటసుబ్రహ్మణ్యం", "மீனாட்சிசுந்தரம் பிள்ளை", "മീനാക്ഷിക്കുട്ടിയമ്മ"]) { expect(await invite({ me }), me).toEqual({ ok: true }); await db.exec("delete from private.pairs"); }
    await invite(); expect(await refusal(ask({ id: MEENA }, "show_buddy", { news: { days: [{ day: "2026-12-28", what: "stopped: chest pain" }], zone: "x" } }))).toBe("23514");
    expect(await refusal(show({}, { last: "My knee hurts" }))).toBe("ok"); await change({ shows: ["last"] }); expect(await refusal(show({}, { last: "My knee hurts" }))).toBe("23514");
  });
});

describe("the yes changes the key", () => {
  const link_saw = (link: string) => ask<View | null>("server", "link_saw", { link, ids: [] });
  it("the link that was sent opens nothing after it, whoever has it, and says no name; only the key does", async () => {
    await invite({ shows: ["week"] }); await show({ 28: "moved" }); expect(await yes()).toMatchObject({ state: "on", them: { today: "moved" } });
    for (const f of [look, (l: string) => yes(l, "A stranger", code("a stranger's key")), stop, (l: string) => nudge("go", l), link_saw]) expect(await f(LINK)).toEqual(ANSWERED);
    expect(await look()).toMatchObject({ state: "on", you: "Arjun", them: { name: "Meena", today: "moved" } }); expect(await look(code("a stranger's key"))).toBeNull(); expect(await rows("nudges")).toBe(0);
    expect((await db.query("select link from private.pairs")).rows).toEqual([{ link: KEY }]);
  });
  it("somebody with an account can't take the place of a friend who said yes, with the link or with the key", async () => {
    await invite(); await yes(); expect(await take({}, RAVI)).toEqual(ANSWERED); expect(await take({}, RAVI, KEY)).toEqual({ no: "nothing" }); expect((await mine(RAVI)).pair).toBeNull(); expect(await pairOf()).toMatchObject({ app: false, other: "Arjun" }); expect((await look())!.state).toBe("on");
  });
  it("two who say yes at the same moment: one is it, and the other one is told that it was answered", async () => {
    await invite(); const both = await Promise.all(["a", "b"].map((k) => yes(LINK, null, code(k)))); expect(both.map((v) => v!.no ?? v!.state).sort()).toEqual(["answered", "on"]);
  });
  it("when our answer was lost, the same device asks again with the same key and gets it", async () => {
    await invite(); await yes(LINK, "Ajju"); expect(await yes(LINK, "Ajju")).toMatchObject({ state: "on", you: "Ajju" }); expect(await yes(LINK, null, code("a guess"))).toEqual(ANSWERED);
  });
  it("a yes without a key of its own is no yes", async () => { await invite(); for (const key of [null, LINK]) expect(await refusal(ask("server", "link_yes", { link: LINK, key, name: null, zone: "x" }))).toBe("22023"); expect((await look(LINK))!.state).toBe("asked"); });
  it("a friend with another phone comes back by a new link, which ends the old key at once, and shows no day before the yes", async () => {
    await invite(); await yes(); await show({ 28: "moved" }); await nudge("go"); const NEW = code("new"), KEY2 = code("the new phone");
    const id = (await db.query<{ id: string }>("select id from private.pairs")).rows[0].id; await db.query("insert into private.push_addresses (pair, side, endpoint, p256dh, auth, kinds, language, zone) values ($1, 'buddy', 'https://push.example/1', $2, $3, '{nudge}', 'en', 'Asia/Kolkata')", [id, "p".repeat(87), "a".repeat(22)]); await ask("server", "link_together", { link: KEY, step: "ready" });
    expect([await rows("push_addresses"), await rows("together")]).toEqual([1, 1]); expect(await again(NEW)).toEqual({ ok: true }); expect([await rows("push_addresses"), await rows("together")]).toEqual([0, 0]);
    expect(await look()).toEqual(ANSWERED); expect(await look(LINK)).toEqual(ANSWERED); expect(await nudge("go")).toEqual(ANSWERED); expect(await stop()).toEqual(ANSWERED); expect(await pairOf()).toMatchObject({ state: "asked", other: "Arjun", app: false, can: [] });
    expect(await look(NEW)).toEqual({ state: "asked", from: "Meena", you: "Arjun", shows: [], quiet_ok: false, language: "hi", until: expect.any(String) }); expect(await nudge("go", NEW)).toEqual({ no: "none" });
    expect(await yes(NEW, null, KEY2)).toMatchObject({ state: "on", you: "Arjun", them: { today: "moved" }, left: 2 }); expect((await look(KEY2))!.state).toBe("on"); for (const l of [LINK, KEY, NEW]) expect(await look(l)).toEqual(ANSWERED);
    await stop(KEY2); for (const l of [LINK, KEY, NEW, KEY2]) expect(await look(l)).toBeNull();
  });
  it("a friend with an account has nothing to lose, so there is no new link; and nobody but the one who invited can make one", async () => {
    await invite(); await take(); for (const p of [MEENA, ARJUN, RAVI]) expect(await again(code("new"), p)).toEqual({ no: "none" }); expect((await pairOf()).state).toBe("on");
  });
  it("nobody can read the old links", async () => { await invite(); await yes(); for (const who of [{ id: MEENA }, "server", "nobody"] as Who[]) expect(await refusal(as(db, who, (tx) => tx.query("select * from private.old_links")))).toBe("42501"); });
});

describe("a name", () => {
  it("changes as often as they like before the yes, and once a day after it, on either side", async () => {
    await invite(); for (const me of ["Meenu", "Minu", "Meena"]) expect(await change({ me })).toEqual({ ok: true }); await take(); expect(await change({ me: "Meenu" })).toEqual({ ok: true }); expect(await change({ me: "Come at six" })).toEqual({ no: "enough" }); expect((await pairOf(ARJUN)).other).toBe("Meenu");
    // The same name again isn't a change, and the rest can still be switched, but not together with another name.
    expect(await change({ me: "Meenu", shows: ["week"] })).toEqual({ ok: true }); expect(await change({ me: "Mee", shows: [] })).toEqual({ no: "enough" }); expect((await pairOf()).mine.shows).toEqual(["week"]);
    expect(await change({ me: "Ajju" }, ARJUN)).toEqual({ ok: true }); expect(await change({ me: "Arjun" }, ARJUN)).toEqual({ no: "enough" }); at("2026-12-29T06:31:00Z"); expect(await change({ me: "Meena" })).toEqual({ ok: true }); expect(await change({ me: "Arjun" }, ARJUN)).toEqual({ ok: true });
  });
});

describe("who sees nothing", () => {
  it("a stranger, an old link, a stopped buddy and a wrong one all get the same nothing, whatever they ask", async () => {
    await invite(); await yes(); await show({ 28: "moved" }); const OLD = code("old"); await stop(); await invite({}, MEENA, OLD); at("2027-01-05T06:30:00Z");
    for (const link of [LINK, KEY, OLD, code("a stranger"), "", "x", "%", LINK.toUpperCase()]) for (const f of [look, (l: string) => yes(l, null, code("a key")), stop, (l: string) => nudge("go", l), (l: string) => ask("server", "link_saw", { link: l, ids: [] })]) expect(await f(link), link).toBeNull();
    expect((await mine(RAVI)).pair).toBeNull(); expect(await ask({ id: RAVI }, "nudge_buddy", { what: "go" })).toEqual({ no: "none" }); expect(await show({ 28: "moved" }, {}, RAVI)).toBe(false); expect(await rows("pair_days")).toBe(0);
  });
  it("stopping, from either side, ends it at once and leaves nothing behind", async () => {
    for (const [end, ended] of [[() => stop(), true], [() => ask({ id: MEENA }, "stop_buddy"), false]] as const) {
      await db.exec("delete from private.pairs"); await invite({ shows: ["week"] }); await yes(); await show({ 27: "moved", 28: "rest" }); await nudge("proud"); await send("thanks"); expect(await rows("nudges")).toBe(2);
      await end(); expect(await emptied()).toEqual(EMPTY); expect(await look()).toBeNull(); expect(await mine()).toEqual({ in: true, agreed: true, pair: null, ended });
      const { rows: left } = await db.query("select state, link, ended_by from private.pairs"); expect(left).toEqual([{ state: "over", link: null, ended_by: ended ? "buddy" : "person" }]);
    }
  });
  it("a link that works can be used 30 times a minute and 600 a day, and stopping still works then", async () => {
    await invite(); await yes(); for (let i = 0; i < 29; i++) expect((await look())!.state).toBe("on");
    expect(await look()).toEqual({ no: "often" }); expect(await nudge("go")).toEqual({ no: "often" }); expect(await rows("nudges")).toBe(0);
    at("2026-12-28T06:31:01Z"); expect((await look())!.state).toBe("on"); await db.exec("update private.link_uses set in_day = 600"); expect(await look()).toEqual({ no: "often" });
    at("2026-12-29T06:29:00Z"); expect(await look()).toEqual({ no: "often" }); at("2026-12-29T06:32:00Z"); expect((await look())!.state).toBe("on");
    await db.exec("update private.link_uses set in_day = 9999"); expect(await stop()).toEqual({ state: "over" }); expect(await look()).toBeNull();
  });
});

describe("what is seen", () => {
  /** Everything a record can hold, each with a word that must never come out. */
  async function secrets(p: string) {
    const log = (kind: string, data: object) => db.query("insert into public.entries (id, person_id, kind, happened_at, day, source, sure, data) values ($1, $2, $3, now(), '2026-12-28', 'tap', 'said', $4)", [uuid(), p, kind, JSON.stringify(data)]);
    await log("weight", { kg: 77.7 }); await log("meal", { slot: "lunch", items: [{ dish: "SECRET-dal", how_much: "1" }] }); await log("sleep", { hours: 3.3, felt: "poor" }); await log("mood", { is: "low" }); await log("pain", { part: "SECRET-knee", sharp: true });
    await log("dose", { medicine: "SECRET-Glycomet", taken: false }); await log("note", { words: "SECRET-note" }); await log("workout", { name: "SECRET-legs", minutes: 33, sets: 3 }); await log("set", { move: "SECRET-squat", card_version: 1 }); await log("sugar", { mg_dl: 333, when: "fasting" }); await log("pressure", { high: 177, low: 99 });
    const thing = (kind: string, id: string, data: unknown) => db.query("insert into public.shared (person_id, kind, id, data) values ($1, $2, $3, $4)", [p, kind, id, JSON.stringify(data)]);
    await thing("setup", "goal", "lose"); await thing("setup", "weight_kg", 77.7); await thing("answer", "1", true); await thing("medicine", "m", { id: "m", name: "SECRET-Glycomet", ingredient: "metformin", strength: null, times: ["08:08"], food: "any", active: true });
    await thing("mark", "t", { kind: "today_over", until: "2026-12-29T00:00:00Z" }); await thing("concern", "c", { id: "c", kind: "pain", what: "knee", state: "now" }); await thing("about", "name", "Meena SECRET");
    await db.query("insert into public.marks (person_id, kind, until) values ($1, 'today_over', now() + interval '1 day')", [p]);
  }
  const KEYS = ["state", "you", "until", "them", "nudges", "left", "can", "name", "day", "today", "quiet", "week", "what", "plan", "last", "cheers", "id", "seen", "sent", "from", "shows", "quiet_ok", "language"];
  const keysIn = (v: unknown): string[] => (Array.isArray(v) ? v.flatMap(keysIn) : v && typeof v === "object" ? Object.entries(v).flatMap(([k, x]) => [k, ...keysIn(x)]) : []);

  it("nothing of the record comes out, whatever is in it and whatever is switched on", async () => {
    await secrets(MEENA); await invite({ shows: ["week", "plan", "last", "cheers"], quiet_ok: true }); const asked = await look(LINK); await yes();
    // A device that sends more than it should: only the four things are taken.
    await ask({ id: MEENA }, "show_buddy", { news: { days: days({ 27: "moved" }), plan: ["2026-12-30"], last: "sit_to_stand", zone: "Asia/Kolkata", weight: 77.7, mood: "low", why: "SECRET-why", today_over: true } });
    const answers = [asked, await look(), await nudge("here"), await ask("server", "link_saw", { link: KEY, ids: [] })], text = JSON.stringify(answers);
    // The one id in it is made by chance, and once in a hundred times it holds a "333" of its own.
    const { sent } = answers[2] as { sent: string }; expect(sent).toMatch(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
    expect(text.replace(sent, "")).not.toMatch(/SECRET|77\.7|333|177|low|knee|glyco|metformin|today_over|lose|08:08|pain/i); expect([...new Set(answers.flatMap(keysIn))].filter((k) => !KEYS.includes(k))).toEqual([]);
    expect(text).not.toContain(MEENA); expect(await look()).toMatchObject({ them: { today: "not_yet", week: [{ day: "2026-12-27", what: "moved" }], plan: ["2026-12-30"], last: "sit_to_stand", cheers: 1, quiet: false } });
    await db.query("delete from public.marks where person_id = $1", [MEENA]);
  });
  it("each of the four is there only while it is switched on, and switching off wipes it", async () => {
    await invite(); await yes(); await show({ 26: "moved", 28: "rest" }, { plan: ["2026-12-28"], last: "sit_to_stand" });
    expect((await look())!.them).toEqual({ name: "Meena", day: "2026-12-28", today: "rest", quiet: false });
    for (const [s, seen] of Object.entries({ week: { week: [{ day: "2026-12-26", what: "moved" }, { day: "2026-12-28", what: "rest" }] }, plan: { plan: [] }, last: { last: null }, cheers: { cheers: 0 } })) { await change({ shows: [s] }); expect((await look())!.them, s).toEqual({ name: "Meena", day: "2026-12-28", today: "rest", quiet: false, ...seen }); }
    await change({ shows: ["plan", "last"], me: "Minu" }); await show({ 28: "rest" }, { plan: ["2026-12-29", "2026-12-27", "2027-01-20", "2026-12-29"], last: "sit_to_stand" });
    expect((await look())!.them).toMatchObject({ name: "Minu", plan: ["2026-12-29"], last: "sit_to_stand" }); await change({ shows: [] }); await change({ shows: ["plan", "last"] }); expect((await look())!.them).toMatchObject({ plan: [], last: null });
    expect((await pairOf()).seen_as).toEqual((await look())!.them);
  });
  it("the week is what the device last said: a log that was taken back is gone, and days too old or still to come aren't shown", async () => {
    await invite({ shows: ["week"] }); await yes(); await show({ 20: "moved", 21: "moved", 22: "moved", 27: "moved", 28: "moved", 29: "rest", 30: "moved" });
    expect((await look())!.them.week).toEqual(days({ 22: "moved", 27: "moved", 28: "moved" })); await show({ 22: "moved", 29: "rest" }); expect((await look())!.them).toMatchObject({ today: "not_yet", week: days({ 22: "moved" }) });
    at("2026-12-29T06:30:00Z"); expect((await look())!.them).toMatchObject({ day: "2026-12-29", today: "rest", week: days({ 29: "rest" }) });
  });
  it("the day is the person's own, and turns at 4 in the morning where they are", async () => {
    await invite(); await yes(); await show({ 28: "moved" }); at("2026-12-28T22:29:00Z"); expect((await look())!.them).toMatchObject({ day: "2026-12-28", today: "moved" }); at("2026-12-28T22:31:00Z"); expect((await look())!.them).toMatchObject({ day: "2026-12-29", today: "not_yet" });
    await show({}, { zone: "America/New_York" }); expect((await look())!.them.day).toBe("2026-12-28"); await show({}, { zone: "Nowhere/Land" }); expect((await look())!.them.day).toBe("2026-12-28");
  });
});

describe("quiet days", () => {
  const quiet = async () => (await look())!.them.quiet, on = (d: string) => at(`2026-12-${d}T06:30:00Z`);
  it("three whole days with neither a movement nor a rest, only if they said so, and not once they move again", async () => {
    on("10"); await invite({ quiet_ok: true }); await yes(); await show({ 10: "moved" });
    on("13"); expect(await quiet()).toBe(false); on("14"); expect(await quiet()).toBe(true); await change({ quiet_ok: false }); expect(await quiet()).toBe(false); await change({ quiet_ok: true });
    await show({ 14: "rest" }); expect(await quiet()).toBe(false); await show({ 14: "moved" }); expect(await quiet()).toBe(false); on("17"); expect(await quiet()).toBe(false); on("18"); expect(await quiet()).toBe(true);
    on("28"); expect(await quiet()).toBe(true); on("29"); expect(await quiet()).toBe(false); // After two weeks nobody is told any more.
  });
  it("a rest day isn't a quiet day, also one that was planned while Taal stayed closed", async () => {
    on("10"); await invite({ quiet_ok: true }); await yes(); await show({ 10: "moved", 11: "rest", 13: "rest", 16: "rest" });
    on("14"); expect(await quiet()).toBe(false); on("15"); expect(await quiet()).toBe(false); on("16"); expect(await quiet()).toBe(false); on("17"); expect(await quiet()).toBe(true); // 12, 14 and 15
  });
  it("a whole week of rest isn't quiet either, once it lies behind them", async () => {
    on("10"); await invite({ quiet_ok: true }); await yes(); const known: Record<string, "moved" | "rest"> = { 10: "moved" }; await show(known); for (const d of ["11", "12", "13", "14", "15", "16", "17"]) { on(d); known[d] = "rest"; await show(known); }
    on("19"); await show(known); await db.exec("select private.forget_old_visitors()"); expect(await quiet()).toBe(false); on("21"); await show(known); expect(await quiet()).toBe(true); // 18, 19 and 20
  });
  it("is counted from the yes for somebody who hasn't moved yet, and the last movement is remembered when its day is old", async () => {
    on("05"); await invite({ quiet_ok: true }); on("08"); await yes(); on("11"); expect(await quiet()).toBe(false); on("12"); expect(await quiet()).toBe(true);
    await show({ 12: "moved" }); on("20"); await show({}); expect(await quiet()).toBe(true); expect((await db.query("select day::text from private.pair_days")).rows).toEqual([{ day: "2026-12-12" }]);
  });
});

describe("nudges", () => {
  it("three a day each way, counted here, also when twenty come at once, and three more after 4 in the morning", async () => {
    await invite(); await yes(); const all = await Promise.all(Array.from({ length: 20 }, () => nudge("go")));
    expect(all.filter((v) => v!.sent)).toHaveLength(3); expect(all.filter((v) => v!.no === "enough")).toHaveLength(17); expect((await look())!.left).toBe(0);
    expect((await Promise.all(["thanks", "go", "here", "proud"].map((w) => send(w)))).map((a) => a.no ?? "sent")).toEqual(["sent", "sent", "sent", "enough"]);
    at("2026-12-28T22:29:00Z"); expect(await nudge("go")).toEqual({ no: "enough" }); at("2026-12-28T22:31:00Z"); expect(await nudge("go")).toMatchObject({ left: 2 }); expect(await rows("nudges")).toBe(7);
  });
  it("only ready-made ones, and only the ones that side may send", async () => {
    await invite(); await yes(); for (const w of ["thanks", "hello there", "", "GO"]) expect(await nudge(w), w).toEqual({ no: "none" }); for (const w of ["kind", "rest", "You're lazy"]) expect(await send(w), w).toEqual({ no: "none" });
    expect(await rows("nudges")).toBe(0);
  });
  it("come in newest first, are seen once, and nobody can mark or read somebody else's", async () => {
    await invite(); await yes(); const a = (await nudge("go"))!.sent!, b = (await nudge("proud"))!.sent!; await send("thanks");
    expect((await pairOf()).nudges).toEqual([{ id: b, what: "proud", day: "2026-12-28", seen: false }, { id: a, what: "go", day: "2026-12-28", seen: false }]);
    await invite({ me: "Ravi" }, RAVI, code("r")); await yes(code("r"), null, code("r's key")); await ask({ id: RAVI }, "saw_nudges", { ids: [a, b] }); await ask("server", "link_saw", { link: KEY, ids: [a, b] }); expect((await pairOf()).nudges.map((n) => n.seen)).toEqual([false, false]);
    await ask({ id: MEENA }, "saw_nudges", { ids: [a] }); expect((await pairOf()).nudges.map((n) => n.seen)).toEqual([false, true]); expect((await look())!.nudges).toMatchObject([{ what: "thanks", seen: false }]);
    // The buddy isn't told whether a line was seen.
    expect(JSON.stringify(await look())).not.toContain(a); at("2027-01-04T06:30:00Z"); expect((await pairOf()).nudges).toEqual([]);
  });
});

describe("a buddy with an account of their own", () => {
  it("takes the invitation, after which the link opens nothing; and sees the same as with the link", async () => {
    await invite({ shows: ["week"] }); await show({ 28: "moved" }); expect(await take({}, MEENA)).toEqual({ no: "own" }); expect(await take()).toEqual({ ok: true });
    for (const f of [look, (l: string) => yes(l), stop]) expect(await f(LINK)).toEqual(ANSWERED); expect(await take({}, RAVI)).toEqual(ANSWERED); expect(await take()).toEqual({ ok: true }); // The second time only our answer was lost.
    expect(await pairOf(ARJUN)).toMatchObject({ side: "buddy", state: "on", me: "Arjun", other: "Meena", app: true, seen_as: null, them: { name: "Meena", today: "moved", week: days({ 28: "moved" }) }, can: ["go", "proud", "here", "rest", "kind"], mine: { shares: false, shows: [], quiet_ok: false } });
    expect(await pairOf()).toMatchObject({ app: true, them: null, other: "Arjun" }); expect(await show({ 28: "moved" }, {}, ARJUN)).toBe(false);
    expect((await send("proud", ARJUN)).id).toBeTruthy(); expect((await pairOf()).nudges).toMatchObject([{ what: "proud" }]);
  });
  it("may show their own days back, by the same rules, and take that back again", async () => {
    await invite(); await db.query("delete from public.consents where person_id = $1", [ARJUN]); expect(await refusal(take({ shares: true }))).toBe("TA001"); await agree(ARJUN);
    expect(await take({ shares: true, shows: ["week"], quiet_ok: true })).toEqual({ ok: true }); expect(await show({ 27: "rest", 28: "moved" }, { last: "sit_to_stand" }, ARJUN)).toBe(true);
    const p = await pairOf(); expect(p.them).toEqual({ name: "Arjun", day: "2026-12-28", today: "moved", quiet: false, week: days({ 27: "rest", 28: "moved" }) }); expect(p.can).toEqual(["go", "proud", "here", "rest", "kind", "thanks"]); expect((await pairOf(ARJUN)).seen_as).toEqual(p.them);
    await change({ shares: false }, ARJUN); expect((await pairOf()).them).toBeNull(); expect((await db.query("select side from private.pair_days")).rows).toEqual([]); await change({ shares: true, shows: ["last"] }, ARJUN); expect((await pairOf()).them).toMatchObject({ today: "not_yet", last: null });
    await as(db, { id: ARJUN }, (tx) => tx.query("update public.consents set withdrawn_at = now() where what = 'health'"), true); expect((await pairOf()).them).toBeNull(); expect((await pairOf(ARJUN)).them).not.toBeNull();
    await change({ shares: false }); expect((await pairOf()).mine.shares).toBe(true); // Whoever invited always shows theirs. To stop is another button.
  });
  it("one buddy at a time, on whichever side, also when both ask at the same moment", async () => {
    expect((await Promise.all([1, 2, 3].map((i) => invite({}, MEENA, code(String(i)))))).map((a) => a.no ?? "ok").sort()).toEqual(["busy", "busy", "ok"]); await ask({ id: MEENA }, "stop_buddy");
    await invite(); await invite({ me: "Ravi" }, RAVI, code("r")); expect(await take({}, RAVI)).toEqual({ no: "busy" }); expect(await take({ me: "Meena" }, MEENA, code("r"))).toEqual({ no: "busy" });
    expect((await Promise.all([take(), take({}, ARJUN, code("r"))])).map((a) => a.no ?? "ok").sort()).toEqual(["busy", "ok"]); expect(await invite({ me: "Arjun" }, ARJUN, code("a"))).toEqual({ no: "busy" });
    // The database holds to it by itself.
    const { rows: [{ id }] } = await db.query<{ id: string }>("insert into private.pairs (person, language, until) values ($1, 'en', now() + interval '1 day') returning id", [RAVI]);
    expect(await refusal(db.query("insert into private.pair_sides (pair, side, who, name, shares) values ($1, 'person', $2, 'Meena', true)", [id, MEENA]))).toBe("23505");
  });
});

describe("what stays, and what goes", () => {
  const cells = async () => (await Promise.all((await db.query<{ t: string }>("select format('%I.%I', schemaname, tablename) t from pg_tables where schemaname in ('public', 'private', 'auth')")).rows.map(async ({ t }) => JSON.stringify((await db.query(`select * from ${t}`)).rows)))).join("\n");
  it("deleting an account takes all of it along, whichever side it was, and the other one is told only that it ended", async () => {
    await invite({ me: "Unusualname", shows: ["week"] }); await take({ me: "Otherunusual", shares: true }); await show({ 28: "moved" }); await show({ 28: "moved" }, {}, ARJUN); await send("go"); await send("go", ARJUN);
    await as(db, { id: ARJUN }, (tx) => tx.query("select public.delete_everything()"), true); let all = await cells(); expect(all).not.toContain(ARJUN); expect(all).not.toMatch(/unusual/i); expect(await emptied()).toEqual(EMPTY); expect(await mine()).toMatchObject({ pair: null, ended: true });
    await db.query("insert into auth.users (id) values ($1)", [ARJUN]); await agree(ARJUN); await invite({ me: "Unusualname" }, MEENA, code("2")); await take({}, ARJUN, code("2"));
    await as(db, { id: MEENA }, (tx) => tx.query("select public.delete_everything()"), true); all = await cells(); expect(all).not.toContain(MEENA); expect(all).not.toMatch(/unusual/i); expect(await rows("pairs")).toBe(0); expect(await mine(ARJUN)).toMatchObject({ pair: null, ended: false });
    // The old sign-in may still be in a browser. It can't start anything.
    expect(await refusal(invite())).toBe("TA001"); await db.query("insert into auth.users (id) values ($1)", [MEENA]);
  });
  it("the download holds their own side, and not the other's name", async () => {
    await invite({ me: "Meena", other: "Somebody", shows: ["last"] }); await yes(); await show({ 28: "moved" }, { last: "sit_to_stand" }); await nudge("proud");
    const { all } = await as(db, { id: MEENA }, async (tx) => (await tx.query<{ all: Record<string, unknown[]> }>("select public.everything() as all")).rows[0]);
    expect(all.buddy).toMatchObject([{ side: "person", state: "on", name: "Meena", shows: ["last"], last: "sit_to_stand" }]); expect(all.buddy_days).toEqual(days({ 28: "moved" })); expect(all.buddy_nudges).toMatchObject([{ what: "proud", sent: false }]); expect(JSON.stringify(all)).not.toMatch(/Somebody|link/);
  });
  it("the night ends links that ran out, and forgets what nobody looks at any more", async () => {
    at("2026-12-10T06:30:00Z"); await invite(); await yes(); await show({ "05": "rest", 10: "moved" }); await nudge("go"); await invite({ me: "Ravi" }, RAVI, code("r"));
    at("2026-12-25T06:30:00Z"); await db.exec("select private.forget_old_visitors()"); expect((await db.query("select person, state from private.pairs order by state")).rows).toEqual([{ person: MEENA, state: "on" }, { person: RAVI, state: "over" }]);
    expect(await rows("nudges")).toBe(0); expect((await db.query("select day::text from private.pair_days")).rows).toEqual([{ day: "2026-12-10" }]); at("2027-01-02T06:30:00Z"); await db.exec("select private.forget_old_visitors()"); expect(await rows("pairs")).toBe(1);
  });
  it("comes to a record that already holds something, and changes none of it", async () => {
    const newer = (f: string) => f.slice(0, 8) >= "20261228", before = await database(MIGRATIONS.filter((f) => !newer(f))); await before.query("insert into public.consents (person_id, what, words_version) values ($1, 'health', '1')", [MEENA]);
    await migrate(before, MIGRATIONS.filter(newer)); expect((await before.query("select what from public.consents where withdrawn_at is null")).rows).toEqual([{ what: "health" }]); expect((await before.query("select 1 from private.pairs")).rows).toEqual([]);
  });
});
