import { addDays, dayOf } from "./day.ts";
import { emptied, versions, type Line } from "./line.ts";
import type { Sender } from "./sender.ts";
import { Settings, USUAL } from "./settings.ts";
import type { Tables } from "./tables.ts";

// Between the device and the record. Every step can be cut off at any point and done again.

/** The part of a sender used here. */
export type Exchange = Pick<Sender, "send" | "since" | "settings">;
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
const isLine = (x: unknown, me: string): x is Line => { const l = x as Line; return typeof l?.id === "string" && typeof l.day === "string" && l.person_id === me; };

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
