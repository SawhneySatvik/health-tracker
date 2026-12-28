import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { forget, newId, NOBODY, remember, yes, type DeviceStore, type KeptIdea, type Medicine, type PlanItem, type PlannedMeal, type Profile } from "../src/index.ts";
import { SHAPES } from "../src/items.ts";
import { Tables } from "../src/tables.ts";
import { ARJUN, as, database, MEENA, refusal } from "./database.ts";
import { Phone, record, settled } from "./phones.ts";
import { forDatabase } from "./shapes.ts";

let db: PGlite;
beforeAll(async () => { db = await database(); });
const agree = (person: string) => db.query("insert into consents (person_id, what, words_version) values ($1, 'health', '1')", [person]);
beforeEach(async () => { await db.exec("delete from entries; delete from shared; delete from people; delete from consents"); await agree(MEENA); await agree(ARJUN); });
const open: DeviceStore[] = [];
afterEach(async () => { vi.useRealTimers(); await Promise.all(open.splice(0).map((s) => s.close().catch(() => {}))); });
const start = async (phone = new Phone(), joined = true, person = MEENA) => { const s = await phone.open(); open.push(s); if (joined) { await s.connect(person, record(db, person).sender); await settled(s); } return s; };
const clockAt = (t: string) => vi.useFakeTimers({ toFake: ["Date"], now: new Date(t) });
/** Two devices of the same person that both know everything so far, and a way to change them apart. */
async function two() {
  const pa = new Phone(), pb = new Phone(), a = await start(pa), b = await start(pb);
  const meet = async (...order: DeviceStore[]) => { for (const s of [...order, ...order]) await settled(s); };
  return { a, b, meet, apart: () => { pa.signal = pb.signal = false; }, together: async (...order: DeviceStore[]) => { pa.signal = pb.signal = true; await meet(...order); } };
}

const telma: Medicine = { id: newId(), name: "Telma 40", ingredient: "telmisartan", strength: "40 mg", times: ["08:00"], food: "any", active: true };
const item = (day: string, o: Partial<PlanItem> = {}): PlanItem => ({ id: newId(), day, slot: "evening", kind: "move", what: "squat 3x10", why: ["You slept 7 hours"], state: "to_do", entry_id: null, ...o });
const full: Partial<Profile> = {
  name: "Meena", birth_year: 1972, talk_level: "less", ready_at: "2026-12-26T04:00:00.000Z",
  look: { shape: "woman", height_cm: 158, build: 0.4, muscle: 0.3, curves: 0.5, skin: "warm_4", hair: "bun", wear: "kurta" },
  setup: { goal: "calm", days: 4, minutes: 25, place: "home", kit: ["mat", "chair"], food_type: "veg", screen: [false, false, true, false, null, false, true, true], doctor_agreed: true, height_cm: 158, weight_kg: null, sex: "woman", time_zone: "Asia/Kolkata", meal_times: { breakfast: "08:30", lunch: "13:00", dinner: "20:00" } },
  concerns: [{ id: newId(), kind: "injury", what: "knee", side: "left", state: "now" }, { id: newId(), kind: "allergy", what: "मूँगफली", state: "now" }],
  medicines: [telma], marks: [{ kind: "today_over", until: "2026-12-27T22:30:00.000Z" }],
};
const idea: KeptIdea = { id: newId(), day: "2026-12-27", from: "food", round: 1, words: "A lighter dinner.", change: { on: "meal", do: "lighten", what: "dinner" }, why: ["slept_badly"], outcome: "taken", rule: null };
const meal: PlannedMeal = { day: "2026-12-27", slot: "lunch", parts: [{ dish: "dal", n: 1 }], entry_id: null };
const all = (s: DeviceStore) => ({ profile: s.profile(), week: s.week(), facts: s.facts(), council: s.council(), meals: s.meals(), asked: s.asked(), logs: s.all() });

describe("the quiet after a danger sign", () => {
  it("comes along to their other device, and so does the day they moved again, and that they took it back", async () => {
    const { a, b, meet } = await two(), until = "2026-12-27T22:30:00.000Z", still = { kind: "still" as const, until };
    await a.saveProfile({ marks: [{ kind: "quiet", until }, still] }); await meet(a, b); expect(b.profile().marks).toEqual(expect.arrayContaining([{ kind: "quiet", until }, still])); expect(await a.notSent()).toBe(0);
    await b.saveProfile({ marks: b.profile().marks.map((m) => (m.kind === "still" ? { ...m, moved: "2026-12-28" } : m)) }); await meet(b, a); expect(a.profile().marks).toContainEqual({ ...still, moved: "2026-12-28" });
    await a.saveProfile({ marks: a.profile().marks.map((m) => (m.kind === "still" ? still : m)) }); await meet(a, b); expect(b.profile().marks).toContainEqual(still);
  });
});

describe("a sign on a device where nobody had signed in yet", () => {
  it("isn't forgotten when they do, and their other device hears of it", async () => {
    const until = "2026-12-28T22:30:00.000Z", marks = [{ kind: "quiet" as const, until }, { kind: "still" as const, until }], a = await start(), b = await start(new Phone(), false);
    await a.saveProfile({ name: "Meena", marks: [{ kind: "no_weight_goals", until: null }] }); await settled(a); await b.saveProfile({ marks }); await b.connect(MEENA, record(db).sender); await settled(b); await settled(a);
    for (const s of [a, b]) { expect(s.profile().name).toBe("Meena"); expect(s.profile().marks).toHaveLength(3); expect(s.profile().marks).toEqual(expect.arrayContaining(marks)); }
  });
});

describe("the shapes in the database", () => {
  it("are the very ones the device checks. If this fails, items.ts changed: replace private.shared_shape in a new migration", async () => {
    for (const [name, shape] of Object.entries(SHAPES)) {
      const [kind, id = "x"] = name.split(".");
      expect((await db.query<{ s: unknown }>("select private.shared_shape($1, $2) s", [kind, id])).rows[0].s, name).toEqual(forDatabase(shape));
    }
    expect((await db.query("select private.shared_shape('setup', 'nonsense') a, private.shared_shape('poem', 'x') b")).rows).toEqual([{ a: null, b: null }]);
  });
  it("refuse what doesn't fit, a fact from Mind, and anything left inside a thing that is gone", async () => {
    const add = (kind: string, id: string, data: unknown, gone = false) => refusal(as(db, { id: MEENA }, (tx) => tx.query("insert into shared (kind, id, data, gone) values ($1, $2, $3, $4)", [kind, id, data === undefined ? null : JSON.stringify(data), gone])));
    const fact = { id: newId(), realm: "move", kind: "like", fact: "Likes mornings", words: null, state: "kept", replaces: null, made_at: "2026-12-26T04:00:00.000Z", last_used: null, until: null };
    expect(await add("fact", fact.id, fact)).toBe("ok");
    for (const [kind, id, data, gone] of [["fact", fact.id, { ...fact, realm: "mind" }], ["setup", "days", 9], ["setup", "days", "3"], ["answer", "0", null], ["medicine", telma.id, { ...telma, times: ["25:00"] }], ["medicine", telma.id, { ...telma, note: "x" }], ["setup", "poem", 1], ["setup", "days", 3, true], ["setup", "days", undefined]] as [string, string, unknown, boolean?][])
      expect(await add(kind, id, data, gone), `${kind} ${JSON.stringify(data)}`).toBe("23514");
    expect(await add("setup", "weight_kg", null)).toBe("ok"); // Asked, and left open.
  });
});

describe("a second device", () => {
  it("starts with all of it: the day, setup, medicines, week, meals and memories", async () => {
    clockAt("2026-12-27T12:00:00+05:30");
    const a = await start(new Phone(), false);
    await a.saveProfile(full);
    await a.savePlan([item("2026-12-27"), item("2026-12-27", { kind: "walk", what: "walk 15" }), item("2026-12-28"), item("2026-12-30", { state: "let_go" })]);
    const kept = remember([], { realm: "move", kind: "like", fact: "Likes mornings", words: "subah accha lagta hai" }, { id: newId(), at: "2026-12-26T05:00:00.000Z" });
    await a.saveFacts(kept.is === "new" ? kept.facts : []);
    await a.saveCouncil({ tried: ["day:2026-12-27"], seen: ["2026-12-27 move squat"], ideas: [idea] }); await a.saveMeals([meal]); await a.saveAsked("medicine_time", "2026-12-26");
    const log = await a.add({ kind: "water", data: { ml: 250 }, source: "tap", sure: "confirmed" }); await a.setPlanItem(a.week()[0].id, "done", log.id);
    // Nothing went anywhere while they were a guest.
    expect((await db.query("select 1 from shared")).rows).toEqual([]);
    await a.connect(MEENA, record(db).sender); await settled(a);
    expect(a.notSent()).toBe(0);
    const b = await start();
    expect(all(b)).toEqual(all(a));
    expect(b.profile()).toEqual({ ...NOBODY, ...full });
    expect(b.week()[0]).toMatchObject({ state: "done", entry_id: log.id });
    expect(b.news()).toEqual([]);
  });
  it("belongs to one person: another gets nothing of it, by any of the ways in", async () => {
    const a = await start(); await a.saveProfile(full); await settled(a);
    const c = await start(new Phone(), true, ARJUN);
    expect(c.profile()).toEqual(NOBODY);
    expect(await as(db, { id: ARJUN }, async (tx) => (await tx.query("select * from shared")).rows)).toEqual([]);
    expect(await as(db, { id: ARJUN }, async (tx) => (await tx.query<{ a: unknown }>("select my_account() a")).rows[0].a)).toEqual({ here: true, agreed: true, logs: 0, things: 0 });
  });
  it("gets a long record page by page, and shows none of it until all of it is there", async () => {
    const a = await start(); await a.saveProfile(full); await a.savePlan(Array.from({ length: 460 }, (_, n) => item(new Date(Date.UTC(2026, 3, 1 + n)).toISOString().slice(0, 10)))); await settled(a);
    const b = await start(new Phone(), false), seen: [boolean, number][] = []; b.watch(() => seen.push([Boolean(b.profile().ready_at), b.week().length]));
    await b.connect(MEENA, record(db).sender); await settled(b);
    expect(b.week()).toEqual(a.week());
    expect(new Set(seen.map(String))).toEqual(new Set(["false,0", "true,460"]));
  });
});

describe("two devices apart", () => {
  it("keep both changes when they are about two different things, whichever comes back first", async () => {
    for (const first of [0, 1]) {
      const { a, b, apart, together, meet } = await two(); await a.saveProfile(full); await meet(a, b);
      apart();
      await a.saveProfile({ setup: { ...a.profile().setup, minutes: 40 }, medicines: [{ ...telma, times: ["09:00"] }] });
      await b.saveProfile({ name: "Meena R", setup: { ...b.profile().setup, goal: "stronger" }, concerns: [] });
      await together(...(first ? [b, a] : [a, b]));
      expect(all(a)).toEqual(all(b));
      expect(a.profile()).toMatchObject({ name: "Meena R", setup: { minutes: 40, goal: "stronger", days: 4 }, concerns: [], medicines: [{ times: ["09:00"] }] });
      await db.exec("delete from shared");
    }
  });
  it("the newer change of the same thing wins, whichever comes back first", async () => {
    for (const late of [0, 1]) {
      clockAt("2026-12-27T12:00:00+05:30");
      const { a, b, apart, together, meet } = await two(); await a.saveProfile(full); await meet(a, b);
      apart();
      await a.saveProfile({ setup: { ...a.profile().setup, minutes: 40 } }); clockAt("2026-12-27T12:05:00+05:30"); await b.saveProfile({ setup: { ...b.profile().setup, minutes: 10 } });
      await together(...(late ? [b, a] : [a, b]));
      expect([a.profile().setup.minutes, b.profile().setup.minutes]).toEqual([10, 10]);
      await db.exec("delete from shared");
    }
  });
  it("a phone whose clock is a year ahead doesn't win for a year", async () => {
    clockAt("2026-12-27T12:00:00+05:30");
    const wrong = new Phone(); wrong.off = 365 * 86_400_000;
    const a = await start(wrong, false); await a.saveProfile({ name: "Old" }); await a.connect(MEENA, record(db).sender); await settled(a);
    clockAt("2026-12-27T12:01:00+05:30");
    const b = await start(); expect(b.profile().name).toBe("Old");
    await b.saveProfile({ name: "New" }); await settled(b); await settled(a);
    expect(a.profile().name).toBe("New");
  });
  it("a danger sign that reopened a health question isn't closed again by another answer given elsewhere", async () => {
    const { a, b, apart, together, meet } = await two(); await a.saveProfile(full); await meet(a, b);
    apart();
    await a.saveProfile({ setup: { ...a.profile().setup, screen: [null, false, true, false, null, false, true, true] }, marks: [...a.profile().marks, { kind: "no_weight_goals", until: null }] });
    await b.saveProfile({ setup: { ...b.profile().setup, screen: [false, false, true, false, false, false, true, true] } });
    await together(b, a);
    expect(b.profile().setup.screen).toEqual([null, false, true, false, false, false, true, true]);
    expect(b.profile().marks.map((m) => m.kind).sort()).toEqual(["no_weight_goals", "today_over"]);
    expect(all(a)).toEqual(all(b));
  });
  it("a change made from an older list takes nothing out that arrived meanwhile", async () => {
    const { a, b, meet } = await two(); await a.saveProfile({ medicines: [telma] }); await meet(a, b);
    const shown = b.profile(); // The page on the laptop, open since before.
    const iron: Medicine = { ...telma, id: newId(), name: "Iron", times: ["21:00"] };
    await a.saveProfile({ medicines: [telma, iron] }); await settled(a);
    // The laptop saves in the very moment in which the other one's medicine arrives.
    const coming = b.sync(), saving = b.saveProfile({ medicines: shown.medicines.map((m) => ({ ...m, food: "after" as const })) });
    await Promise.all([coming, saving]); await meet(b, a);
    expect(b.profile().medicines.map((m) => [m.name, m.food])).toEqual([["Telma 40", "after"], ["Iron", "any"]]);
    expect(all(a)).toEqual(all(b));
  });
});

describe("the week, planned apart", () => {
  it("never doubles a day: two weeks made on two devices become one", async () => {
    clockAt("2026-12-27T12:00:00+05:30");
    const { a, b, apart, together } = await two(); apart();
    const days = ["2026-12-27", "2026-12-28", "2026-12-29"];
    await a.savePlan(days.map((d) => item(d))); clockAt("2026-12-27T12:01:00+05:30"); await b.savePlan(days.map((d) => item(d, { what: "tree 2x30" })));
    await together(a, b);
    expect(a.week()).toEqual(b.week());
    expect(a.week().map((i) => [i.day, i.what])).toEqual(days.map((d) => [d, "tree 2x30"]));
  });
  it("what was ticked off on one stays done when the other planned that day again", async () => {
    for (const first of [0, 1]) {
      clockAt("2026-12-27T12:00:00+05:30");
      const { a, b, apart, together, meet } = await two(), mine = item("2026-12-27"); await a.savePlan([mine, item("2026-12-28")]); await meet(a, b);
      apart();
      const log = await a.add({ kind: "workout", data: { name: "Squat", minutes: 10, sets: 3 }, source: "coach", sure: "said" }); await a.setPlanItem(mine.id, "done", log.id);
      clockAt("2026-12-27T12:01:00+05:30"); await b.savePlan([item("2026-12-27"), item("2026-12-27", { kind: "breath", what: "box 5" }), item("2026-12-28", { what: "tree 2x30" })]);
      await together(...(first ? [b, a] : [a, b]));
      expect(a.week()).toEqual(b.week());
      expect(a.week().map((i) => [i.day, i.what, i.state])).toEqual([["2026-12-27", "squat 3x10", "done"], ["2026-12-27", "box 5", "to_do"], ["2026-12-28", "tree 2x30", "to_do"]]);
      await db.exec("delete from shared; delete from entries");
    }
  });
  it("a log taken back on one device opens its plan again on both", async () => {
    const { a, b, meet } = await two(), day = new Date().toISOString().slice(0, 10), mine = item(day); await a.savePlan([mine]);
    const log = await a.add({ kind: "water", data: { ml: 100 }, source: "tap", sure: "said" }); await a.setPlanItem(mine.id, "done", log.id); await meet(a, b);
    expect(b.week()[0].state).toBe("done");
    await b.remove(log.id); await meet(b, a);
    expect(a.week()[0]).toMatchObject({ state: "to_do", entry_id: null });
  });
});

describe("medicines never vanish silently", () => {
  const iron: Medicine = { ...telma, id: newId(), name: "Iron", strength: null, times: ["21:00"] };
  it("one taken out elsewhere goes, and this device says which, with everything needed to put it back", async () => {
    const { a, b, meet } = await two(); await a.saveProfile({ medicines: [telma, iron] }); await meet(a, b);
    await a.saveProfile({ medicines: [telma] }); await meet(a, b);
    expect(b.profile().medicines).toEqual([telma]);
    expect(b.news()).toEqual([{ id: iron.id, what: "gone", medicine: iron }]);
    expect(a.news()).toEqual([]); // The person did it here.
    await b.saveProfile({ medicines: [...b.profile().medicines, b.news()[0].medicine] }); await b.heard(iron.id); await meet(b, a);
    expect(a.profile().medicines).toEqual([telma, iron]);
    expect(b.news()).toEqual([]);
  });
  it("a removal wins over an older edit, and an edit made after it wins over the removal", async () => {
    for (const edit of ["before", "after"]) {
      clockAt("2026-12-27T12:00:00+05:30");
      const { a, b, apart, together, meet } = await two(); await a.saveProfile({ medicines: [telma] }); await meet(a, b); apart();
      const change = () => b.saveProfile({ medicines: [{ ...telma, times: ["10:00"] }] }), remove = () => a.saveProfile({ medicines: [] });
      await (edit === "before" ? change() : remove()); clockAt("2026-12-27T12:05:00+05:30"); await (edit === "before" ? remove() : change());
      await together(a, b);
      expect([a, b].map((s) => s.profile().medicines.map((m) => m.times))).toEqual(edit === "before" ? [[], []] : [[["10:00"]], [["10:00"]]]);
      expect(b.news().map((n) => n.what)).toEqual(edit === "before" ? ["gone"] : []);
      await db.exec("delete from shared");
    }
  });
  it("the same one written down on two devices is kept once, and one with another time stays and is pointed out", async () => {
    const a = await start(); await a.saveProfile({ medicines: [telma, iron], concerns: [{ id: newId(), kind: "condition", what: "heart", state: "now" }] }); await settled(a);
    const b = await start(new Phone(), false);
    await b.saveProfile({ medicines: [{ ...telma, id: newId(), name: "telma-40 " }, { ...iron, id: newId(), times: ["07:00"] }], concerns: [{ id: newId(), kind: "condition", what: "heart", state: "now" }] });
    await b.connect(MEENA, record(db).sender); for (const s of [b, a, b]) await settled(s);
    expect(b.profile().medicines.map((m) => m.times[0]).sort()).toEqual(["07:00", "08:00", "21:00"]);
    expect(b.profile().concerns).toHaveLength(1);
    expect(b.news().map((n) => [n.what, n.medicine.name])).toEqual([["twice", "Iron"]]);
    expect(new Set(a.profile().medicines.map((m) => m.id))).toEqual(new Set(b.profile().medicines.map((m) => m.id)));
  });
});

describe("a memory taken back", () => {
  it("is gone everywhere for good, even where it was changed later, and none of its words are left in the record", async () => {
    clockAt("2026-12-27T12:00:00+05:30");
    const { a, b, apart, together, meet } = await two(), made = remember([], { realm: "health", kind: "pain", fact: "SECRET_FACT", words: "SECRET_WORDS" }, { id: newId(), at: "2026-12-26T05:00:00.000Z" });
    if (made.is !== "new") throw new Error();
    await a.saveFacts(made.facts); await meet(a, b);
    apart(); await a.saveFacts(forget(a.facts(), made.fact.id)); clockAt("2026-12-27T12:10:00+05:30"); await b.saveFacts(yes(b.facts(), made.fact.id));
    await together(a, b);
    expect(b.facts().filter((f) => f.fact)).toEqual([]); expect(a.facts().filter((f) => f.fact)).toEqual([]);
    expect(JSON.stringify((await db.query("select * from shared")).rows)).not.toContain("SECRET");
  });
  it("from Mind never leaves the device", async () => {
    const a = await start(); await a.saveFacts([{ id: newId(), realm: "mind", kind: "habit", fact: "MIND_SECRET", words: null, state: "kept", replaces: null, made_at: "2026-12-26T05:00:00.000Z", last_used: null, until: null }]); await settled(a);
    expect((await db.query("select * from shared")).rows).toEqual([]);
    expect(a.facts()).toHaveLength(1); expect(a.notSent()).toBe(0);
  });
});

describe("the yes", () => {
  it("without one, or once it is taken back, the record takes no log and no thing", async () => {
    await db.exec("delete from consents");
    const phone = new Phone(), a = await start(phone, false); await a.add({ kind: "water", data: { ml: 250 }, source: "tap", sure: "said" }); await a.saveProfile(full);
    await a.connect(MEENA, record(db).sender); await settled(a);
    expect((phone.trouble[0] as { code: string }).code).toBe("TA001");
    expect((await db.query("select 1 from shared union all select 1 from entries")).rows).toEqual([]);
    await agree(MEENA); await settled(a); expect(a.notSent()).toBe(0);
    await db.exec("update consents set withdrawn_at = now()");
    await a.saveProfile({ name: "Not sent" }); await settled(a);
    expect(JSON.stringify((await db.query("select * from shared")).rows)).not.toContain("Not sent");
    expect(a.notSent()).toBe(1);
  });
  it("a deleted person's token starts nothing again, and their page can tell", async () => {
    const id = newId(); await db.query("insert into auth.users (id) values ($1)", [id]); await agree(id);
    await as(db, { id }, (tx) => tx.query("select delete_everything()"), true);
    expect(await as(db, { id }, async (tx) => (await tx.query<{ a: { here: boolean; agreed: boolean } }>("select my_account() a")).rows[0].a)).toMatchObject({ here: false, agreed: false });
    expect(await refusal(as(db, { id }, (tx) => tx.query("insert into consents (what, words_version) values ('health', '1')")))).toBe("23503");
    expect(await refusal(as(db, { id }, (tx) => tx.query("select share_things('[]')")))).toBe("TA001");
  });
});

describe("leaving", () => {
  it("counts every change that was never sent, not only logs", async () => {
    const phone = new Phone(), a = await start(phone); await a.saveProfile({ name: "Meena" }); await settled(a);
    expect(a.notSent()).toBe(0);
    phone.setSignal(false); await a.saveProfile({ name: "M", birth_year: 1980 });
    expect(await a.leave()).toEqual({ left: false, waiting: 2 });
    expect(await a.leave(true)).toEqual({ left: true, waiting: 0 });
    expect([a.profile(), a.person().local, a.account()]).toEqual([NOBODY, true, null]);
  });
  it("can keep everything on this device and delete the record, older logs too, and join another one later", async () => {
    const id = newId(), next = newId(); await db.query("insert into auth.users (id) values ($1), ($2)", [id, next]); await agree(id); await agree(next);
    clockAt("2026-12-01T12:00:00+05:30");
    const r = record(db, id), a = await start(new Phone(), false); await a.connect(id, r.sender);
    await a.add({ kind: "water", data: { ml: 111 }, source: "tap", sure: "said" }); await a.saveProfile(full); await settled(a);
    clockAt("2026-12-27T12:00:00+05:30"); await a.add({ kind: "water", data: { ml: 222 }, source: "tap", sure: "said" }); await settled(a);
    expect(a.all()).toHaveLength(1); // The older one is only in the record by now.
    await a.keepHereOnly(r.sender);
    expect((await db.query("select 1 from auth.users where id = $1", [id])).rows).toEqual([]);
    expect(a.all().map((e) => e.data)).toEqual([{ ml: 111 }, { ml: 222 }]); expect(a.person().local).toBe(true); expect(a.profile()).toMatchObject(full);
    await a.connect(next, record(db, next).sender); await settled(a);
    expect((await db.query("select 1 from entries where person_id = $1", [next])).rows).toHaveLength(2);
    expect(a.notSent()).toBe(0);
  });
});

describe("a newer app on the other device", () => {
  it("a thing this one can't read is kept aside, takes nothing down with it, and is read after an update", async () => {
    const phone = new Phone(), r = record(db), later = { kind: "poem", id: "x", at: "2026-12-26T05:00:00.000Z", gone: false, data: "roses" };
    const a = await start(); await a.saveProfile({ name: "Meena", setup: { goal: "calm" } }); await settled(a);
    const b = await phone.open(); await b.connect(MEENA, { ...r.sender, share: async (c, m) => { const p = await r.sender.share(c, m); return { ...p, things: [later, ...p.things.map((t) => (t.kind === "setup" ? { ...t, data: "dancing" } : t))] }; } }); await settled(b);
    expect(b.profile()).toMatchObject({ name: "Meena", setup: {} }); await b.close();
    const tables = new Tables("taal", phone.engine), unread = (await tables.look("unread"))!;
    expect(Object.keys(unread).sort()).toEqual(["poem x", "setup goal"]);
    // What an update does: "dancing" becomes something it knows.
    await tables.keep("unread", { ...unread, "setup goal": { ...unread["setup goal"], data: "stronger" } }); tables.close();
    const again = await phone.open(); open.push(again);
    expect(again.profile().setup).toEqual({ goal: "stronger" });
  });
});
