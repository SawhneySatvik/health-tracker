import { addDays, dayOf } from "./day.ts";
import { QUIET } from "./council.ts";
import { itemsOf, keyOf, namesakes, partsOf, plain, same, shapeOf, twins, withChanges, withDone, type Items, type Known } from "./items.ts";
import { emptied, versions, type Line } from "./line.ts";
import type { PlanItem } from "./plan.ts";
import { NOBODY, type Medicine } from "./profile.ts";
import type { Sender, Thing } from "./sender.ts";
import { Settings, USUAL } from "./settings.ts";
import type { News, Stamp, Tables } from "./tables.ts";

// Between the device and the record. Every step can be cut off at any point and done again.

/** The part of a sender used here. */
export type Exchange = Pick<Sender, "send" | "since" | "share" | "settings">;
const AT_ONCE = 50;
/** How many days a device keeps once the record has them. */
export const DAYS_KEPT = 14;

/** Someone signed out, or deleted everything, here or in another tab. What was on its way is no longer ours to send or save. */
export class Stopped extends Error {}
const stillMine = async (db: Tables, me: string) => { if ((await db.look("person"))?.id !== me) throw new Stopped(); };

/** Sends what waits, in the order it was made. A line leaves only after the record has answered for it. */
export async function sendWaiting(db: Tables, sender: Exchange, me: string, done: (days: string[], sent: number) => Promise<void>) {
  for (;;) {
    const batch = await db.all(async () => {
      await stillMine(db, me);
      const next = await db.waiting.orderBy("n").filter((w) => !w.why).limit(AT_ONCE).toArray();
      return (await db.lines.bulkGet(next.map((w) => w.id))).filter((l) => l !== undefined);
    });
    if (!batch.length) return;
    const ids = new Set(batch.map((l) => l.id));
    const answers = (await sender.send(batch)).filter((a) => ids.has(a.id));
    if (!answers.length) throw new Error("The record gave no answer for these logs.");
    await db.all(async () => {
      await stillMine(db, me);
      for (const a of answers) {
        const waiting = db.waiting.where("id").equals(a.id);
        await (a.ok ? waiting.delete() : waiting.modify({ why: a.why ?? "refused" }));
      }
    });
    await done([...new Set(batch.map((l) => l.day))], answers.filter((a) => a.ok).length);
  }
}

const iso = (t: string) => (Number.isNaN(Date.parse(t)) ? t : new Date(t).toISOString());
/** Enough to file it under a day. A line from a newer app may hold more than we can read: it is kept, and shows after an update. */
export const isLine = (x: unknown, me: string): x is Line => { const l = x as Line; return typeof l?.id === "string" && typeof l.day === "string" && l.person_id === me; };

/** Fetches what is new in the record, page by page, and remembers how far it got. Gives back the record's own time. */
export async function fetchNew(db: Tables, sender: Exchange, me: string, done: (days: string[], got: number) => Promise<void>): Promise<string> {
  for (;;) {
    const mark = (await db.look("mark")) ?? null;
    const page = await sender.since(mark);
    const lines = page.lines.filter((l) => isLine(l, me)), days = new Set(lines.map((l) => l.day));
    let got = 0;
    await db.all(async () => {
      await stillMine(db, me);
      for (const l of lines) {
        const here = await db.lines.get(l.id);
        if (!here) got++;
        // Removed here a moment ago: the record hasn't heard yet, and its copy must not bring the words back.
        await db.lines.put({ ...l, happened_at: iso(l.happened_at), made_at: iso(l.made_at), data: here?.data === null ? null : l.data });
      }
      // A removal from another device also reaches fixes made here that the record hasn't seen yet.
      for (const l of lines) if (l.replaces) { const empty = emptied(await db.versionsOf(l.id)); await db.lines.bulkPut(empty); for (const e of empty) days.add(e.day); }
      await db.keep("mark", page.mark);
    });
    if (days.size) await done([...days], got);
    if (!page.more || page.mark === mark) return page.now;
  }
}

/** Everything on the device that isn't a log. Call it and `keepKnown` inside one step of the tables. */
export async function knownIn(db: Tables): Promise<Known> {
  const plan = (await db.plan.toArray()).sort((a, b) => a.n - b.n).map(({ n: _n, ...i }) => i);
  return { plan, profile: { ...NOBODY, ...(await db.look("profile")) }, facts: (await db.look("facts")) ?? [], council: { ...QUIET, ...(await db.look("council")) }, meals: (await db.look("meals")) ?? [], later: (await db.look("later")) ?? {} };
}
export async function keepKnown(db: Tables, was: Known, now: Known) {
  if (!same(was.plan, now.plan)) { await db.plan.clear(); await db.plan.bulkAdd(now.plan.map((i, n) => ({ ...i, n }))); }
  for (const part of ["profile", "facts", "council", "meals", "later"] as const) if (!same(was[part], now[part])) await db.keep(part, now[part]);
}
/** The time of a change: now, and always after the version it was made from, whatever this phone's clock says. */
export const after = (now: number, before?: Stamp) => new Date(Math.max(now, before ? Date.parse(before.at) + 1 : 0)).toISOString();
/** The record has to hear of it, if it is a thing that travels at all. */
export const toSend = (key: string, at: string): Stamp => (shapeOf(key) ? { at, waiting: true } : { at });

/**
 * Shares everything that isn't a log. Looks first and sends after, so that a day planned again here can keep what was ticked off there.
 * The newest change of each thing wins, in the record and here. What this device lost to is taken over, and a medicine that went or changed is written down to be told.
 */
export async function shareThings(db: Tables, sender: Exchange, me: string, clock: () => number, done: () => Promise<void>) {
  for (let looking = true; ; looking = false) {
    const { mark, sent } = await db.all(async () => {
      await stillMine(db, me);
      const items = itemsOf(await knownIn(db)), stamps = (await db.look("stamps")) ?? {};
      const waiting = looking ? [] : Object.entries(stamps).filter(([, s]) => s.waiting && !s.why).slice(0, AT_ONCE);
      return { mark: (await db.look("thingsMark")) ?? null, sent: waiting.map(([key, { at }]): Thing => { const [kind, id] = partsOf(key), gone = !items.has(key); return { kind, id, at, gone, ...(!gone && { data: items.get(key) }) }; }) };
    });
    if (!looking && !sent.length) return;
    const page = await sender.share(sent, mark), asked = new Map(sent.map((t) => [keyOf(t.kind, t.id), t]));
    if (sent.length && !page.answers.some((a) => asked.has(keyOf(a.kind, a.id)))) throw new Error("The record gave no answer for these things.");
    // All of it is put in at once. With only half there, the app would see someone who has set up and has no plan, and make them a new one.
    while (page.more) {
      const next = await sender.share([], page.mark); if (next.mark === page.mark) break;
      page.things.push(...next.things); page.mark = next.mark; page.more = next.more;
    }
    let changed = false;
    await db.all(async () => {
      await stillMine(db, me);
      const stamps = { ...(await db.look("stamps")) }, was = await knownIn(db);
      for (const a of page.answers) {
        const key = keyOf(a.kind, a.id), now = stamps[key];
        if (now && now.at === asked.get(key)?.at) stamps[key] = a.ok ? { at: now.at } : { ...now, why: a.why ?? "refused" };
      }
      const { news, unread, now } = take(page.things, was, stamps, clock());
      changed = now !== was;
      await keepKnown(db, was, now);
      await db.keep("stamps", stamps);
      await db.keep("thingsMark", page.mark);
      if (Object.keys(unread).length) await db.keep("unread", { ...(await db.look("unread")), ...unread });
      if (news.length) { const old = ((await db.look("news")) ?? []).filter((n) => !news.some((m) => m.id === n.id)); await db.keep("news", [...old, ...news]); }
    });
    if (changed || sent.length) await done();
  }
}

/** Puts what came from the record into what is here. Changes `stamps` as it goes. */
export function take(things: Thing[], was: Known, stamps: Record<string, Stamp>, clock: number): { now: Known; news: News[]; unread: Record<string, Thing> } {
  const items = itemsOf(was), changes: Items = new Map(), unread: Record<string, Thing> = {};
  for (const t of things) {
    const key = keyOf(t.kind, t.id), at = iso(t.at), mine = stamps[key], here = items.get(key), forGood = t.kind === "fact" && t.gone;
    const read = t.gone ? { success: true as const, data: undefined } : shapeOf(key)?.safeParse(t.data);
    if (!read?.success) { unread[key] = t; stamps[key] = { at }; continue; }
    const theirs = read.data, days = t.kind === "day" && mine?.waiting && here && theirs ? { mine: here as PlanItem[], theirs: theirs as PlanItem[] } : null;
    if (mine?.waiting && !forGood && mine.at > at) { if (days) changes.set(key, withDone(days.mine, days.theirs)); continue; }
    const kept = days ? withDone(days.theirs, days.mine) : theirs;
    stamps[key] = same(kept, theirs) ? { at } : { at: after(clock, { at }), waiting: true };
    if (!same(here, kept)) changes.set(key, kept);
  }
  if (!changes.size) return { now: was, news: [], unread };
  const joined = withChanges(was, changes), double = twins(joined), now = withChanges(joined, double);
  for (const key of double.keys()) stamps[key] = { at: after(clock, stamps[key]), waiting: true };
  return { now, unread, news: heard(was.profile.medicines, now.profile.medicines) };
}
/** A medicine never goes or changes without a word. */
function heard(before: Medicine[], now: Medicine[]): News[] {
  const old = new Set(namesakes(before).map((m) => m.id)), name = (m: Medicine) => plain(m.name);
  return [
    ...before.flatMap((medicine): News[] => {
      const next = now.find((m) => m.id === medicine.id);
      if (next) return same(next, medicine) ? [] : [{ id: medicine.id, what: "changed", medicine }];
      return now.some((m) => name(m) === name(medicine)) ? [] : [{ id: medicine.id, what: "gone", medicine }];
    }),
    ...namesakes(now).filter((m) => !old.has(m.id)).map((medicine): News => ({ id: medicine.id, what: "twice", medicine })),
  ];
}

/** For settings, the last change to reach the record wins. Only what was changed is sent. */
export async function shareSettings(db: Tables, sender: Exchange, me: string) {
  const sent = await db.look("changed");
  const theirs = Settings.partial().safeParse(await sender.settings(sent?.set ?? null));
  await db.all(async () => {
    await stillMine(db, me);
    const now = await db.look("changed"), newer = now && now.n !== sent?.n ? now.set : {};
    if (now && now.n === sent?.n) await db.kept.delete("changed");
    if (theirs.success) await db.keep("settings", { ...USUAL, ...(await db.look("settings")), ...theirs.data, ...newer });
  });
}

/** Lets go of days that are safe in the record. Goes by the record's clock: a phone that thinks it is 2030 must not clear itself. */
export async function letGo(db: Tables, now: string, zone: string): Promise<string[]> {
  const first = addDays(dayOf(now, zone), -DAYS_KEPT);
  return db.all(async () => {
    if (!(await db.lines.where("day").below(first).count())) return [];
    const waiting = new Set((await db.waiting.toArray()).map((w) => w.id));
    // A log goes with all its versions or not at all. Otherwise an old version could show up again.
    const go = versions(await db.lines.toArray()).filter((log) => log.every((l) => l.day < first && !waiting.has(l.id))).flat();
    await db.lines.bulkDelete(go.map((l) => l.id));
    return [...new Set(go.map((l) => l.day))];
  });
}
