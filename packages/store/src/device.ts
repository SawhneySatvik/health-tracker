import { dayOf, newId, realTime, type Drift } from "./day.ts";
import { DATA, Entry, type DataOf, type Kind, type Store } from "./entry.ts";
import { after, fetchNew, isLine, keepKnown, knownIn, letGo, sendWaiting, shareSettings, shareThings, Stopped, take, toSend, type Exchange } from "./exchange.ts";
import { changesBetween, itemsOf, NOTHING, withChanges, type Items, type Known } from "./items.ts";
import { current, emptied, entryIn, newest, type Line } from "./line.ts";
import { Fact } from "./facts.ts";
import { Council, PlannedMeal } from "./council.ts";
import { PlanItem, type Today } from "./plan.ts";
import { Profile } from "./profile.ts";
import { browserSignal, type Sender, type Signal } from "./sender.ts";
import { Settings, USUAL } from "./settings.ts";
import { toSheet } from "./sheet.ts";
import { STEPS, Tables, type Engine, type Kept, type News, type Step } from "./tables.ts";

export interface Options {
  /** What the tables are called on the device. */
  name?: string;
  now?: () => number;
  /** Where the person is, such as "Asia/Kolkata". The day turns over at 4 am there. */
  zone?: () => string;
  signal?: Signal;
  /** Runs something later. Gives back a way to call it off. */
  later?: (ms: number, run: () => void) => () => void;
  /** Hears about failed sends. They are tried again whatever it does. Never log what is inside a log. */
  trouble?: (error: unknown) => void;
  engine?: Engine;
  steps?: Step[];
}

/** For a spreadsheet: one line, with the setup's answers beside the name. */
const flat = ({ setup, look, concerns: _c, medicines: _m, marks, ...me }: Profile) => ({ ...me, ...setup, look: look ? `${look.shape} ${look.height_cm} cm ${look.skin} ${look.hair} ${look.wear}` : null, marks: marks.map((m) => m.kind).join(" ") });
const FIRST_PAUSE = 2_000, LONGEST_PAUSE = 5 * 60_000, PATIENCE = 30_000;
interface Day { entries: Entry[]; waiting: ReadonlySet<string>; key: string }
/** For things written down by an app that kept no times yet. */
const LONG_AGO = "2026-12-01T00:00:00.000Z";
const EMPTY: Day = { entries: [], waiting: new Set(), key: "" };

/** Opens the logs on this device. Works at once and for ever with no account, no server and no signal. */
export async function openStore(o: Options = {}): Promise<DeviceStore> {
  const store = new DeviceStore(o);
  await store.start();
  return store;
}

export class DeviceStore implements Store {
  private db: Tables;
  private phoneClock; private zone; private signal; private later; private trouble;
  /** Whose record we talk to. Held together, so that nothing can ever go to the wrong one. */
  private link: { person: string; sender: Sender } | null = null;

  // A copy in memory of what is on the device, so that screens can read without waiting.
  private lines = new Map<string, Line[]>();
  private unsent = new Set<string>();
  private days = new Map<string, Day>();
  /** Setup, medicines, plan, memories and the rest: everything that isn't a log. */
  private known: Known = NOTHING;
  private set: Settings = USUAL;
  private whose: Kept["person"] = { id: "", local: true };
  private signed: Kept["account"] | null = null;
  private told: News[] = [];
  private open = 0;
  private everything: Entry[] = [];
  private today_: Today | null = null;
  private drift: Drift | undefined;

  private tellers = new Set<() => void>();
  private reading: Promise<unknown> = Promise.resolve();
  private running: ReturnType<DeviceStore["sync"]> | null = null;
  private again = false;
  private tries = 0;
  private callOff = () => {};
  private stopWatching = () => {};
  private tabs: BroadcastChannel | null = null;

  constructor(o: Options) {
    this.db = new Tables(o.name ?? "taal", o.engine, o.steps ?? STEPS);
    this.phoneClock = o.now ?? Date.now;
    this.zone = o.zone ?? (() => Intl.DateTimeFormat().resolvedOptions().timeZone);
    this.signal = o.signal ?? browserSignal;
    this.later = o.later ?? ((ms: number, run: () => void) => { const t = setTimeout(run, ms); return () => clearTimeout(t); });
    this.trouble = o.trouble ?? (() => {});
  }

  /** Used by `openStore`. */
  async start() {
    await this.db.all(async () => {
      if (!(await this.db.look("person"))) await this.db.keep("person", { id: newId(), local: true });
      // A log the record refused gets another chance each time the app opens: the app or the record may be newer now.
      await this.db.waiting.filter((w) => Boolean(w.why)).modify({ why: undefined });
      const was = await knownIn(this.db), before = await this.db.look("stamps"), stamps = Object.fromEntries(Object.entries(before ?? {}).map(([key, { why: _why, ...s }]) => [key, s]));
      for (const key of itemsOf(was).keys()) stamps[key] ??= toSend(key, was.profile.ready_at ?? LONG_AGO);
      // Things from a newer app, now that this one may be newer too.
      const { now, unread } = take(Object.values((await this.db.look("unread")) ?? {}), was, stamps, this.now());
      await keepKnown(this.db, was, now); await this.db.keep("unread", unread);
      if (before || Object.keys(stamps).length) await this.db.keep("stamps", stamps);
    });
    await this.read();
    // Another tab of the same app: it says which days changed, and nothing about what is in them.
    if (typeof BroadcastChannel !== "undefined") {
      this.tabs = new BroadcastChannel(`taal:${this.db.name}`);
      this.tabs.onmessage = (e: MessageEvent<string[] | null>) => { this.read(e.data ?? undefined).catch((e) => this.trouble(e)); };
      (this.tabs as { unref?: () => void }).unref?.();
    }
    this.stopWatching = this.signal.watch(() => { this.tell(); this.soon(); });
  }

  /** Stops sending and lets go of the tables. Nothing is lost. */
  async close() {
    this.stopWatching(); this.callOff(); this.tabs?.close(); this.tellers.clear(); this.link = null; this.trouble = () => {};
    await this.reading;
    this.db.close();
  }

  // Logs

  /** Resolves once it is safe on the device. Sending goes on by itself. */
  async add<K extends Kind>(e: { kind: K; data: DataOf[K]; source: Entry["source"]; sure: Entry["sure"]; happened_at?: string }): Promise<Entry<K>> {
    const at = new Date(e.happened_at ?? this.now());
    const line = await this.write(async (person_id) => ({ ...this.fresh(person_id), kind: e.kind, data: e.data, source: e.source, sure: e.sure, happened_at: at.toISOString(), day: dayOf(at, this.zone()) }));
    return entryIn(line!) as Entry<K>;
  }

  /** Changes part of a log. The old line stays, and a new one takes its place. Whatever the person has looked at and changed counts as confirmed. */
  async fix(id: string, data: Partial<DataOf[Kind]>): Promise<Entry> {
    const line = await this.write(async (person_id) => {
      const now = newest(await this.db.versionsOf(id));
      if (!now) throw new Error("That log is not here any more.");
      return { ...now, ...this.fresh(person_id), data: DATA[now.kind].parse({ ...now.data, ...data }) as Line["data"], sure: "confirmed", replaces: now.id };
    });
    return entryIn(line!);
  }

  /** Takes a log back. What was in it is wiped at once, here and later in the record. Doing it twice does no harm. */
  async remove(id: string): Promise<void> {
    await this.write(async (person_id) => {
      const log = await this.db.versionsOf(id), last = newest(log);
      if (!last) return null;
      const ids = new Set(log.map((l) => l.id)), known = await knownIn(this.db);
      await this.put(changesBetween(itemsOf(known), itemsOf({ ...known, plan: known.plan.map((i) => (i.entry_id && ids.has(i.entry_id) ? { ...i, state: "to_do", entry_id: null } : i)) })));
      return { ...last, ...this.fresh(person_id), data: null, replaces: last.id, gone: true };
    });
  }

  /** Keeps logs that our server made during a turn, with the ids it gave them. One that is already here is left alone. */
  async keep(entries: Entry[]): Promise<void> {
    for (const e of entries.map((x) => Entry.parse(x))) await this.write(async (person_id) => ((await this.db.lines.get(e.id)) ? null : { ...e, person_id, data: e.gone ? null : e.data, made_at: this.stamp() }));
  }

  /** The logs of one day, in the order they happened. The same list comes back until something in it changes or is sent. */
  day(day: string): Entry[] { return (this.days.get(day) ?? EMPTY).entries; }
  /** Ids of that day's logs that the record doesn't have yet. */
  waiting(day: string): ReadonlySet<string> { return (this.days.get(day) ?? EMPTY).waiting; }

  // Watching

  /** Calls back after any change, from this tab or another. Gives back a way to stop. Fits React's `useSyncExternalStore`. */
  watch = (tell: () => void): (() => void) => { this.tellers.add(tell); return () => { this.tellers.delete(tell); }; };
  /** Calls back now, and again whenever that day changes. */
  watchDay(day: string, tell: (entries: Entry[]) => void): () => void {
    let last = this.day(day);
    tell(last);
    return this.watch(() => { const now = this.day(day); if (now !== last) tell(last = now); });
  }

  // Today and the plan

  /** What is done today, what is next, and what can wait. */
  today(): Today {
    const day = dayOf(this.now(), this.zone());
    if (this.today_?.day === day) return this.today_;
    const [next = null, ...later] = this.known.plan.filter((i) => i.day === day && i.state === "to_do");
    return this.today_ = { day, done: this.day(day), next, later };
  }
  /** The whole plan on this device, in order. */
  week(): PlanItem[] { return this.known.plan; }
  /** Every log on this device, oldest first, as it stands now. */
  all(): Entry[] { return this.everything; }
  /** Puts this week's plan on the device, day by day, in place of the one before. */
  async savePlan(items: PlanItem[]): Promise<void> { await this.save({ plan: items.map((i) => PlanItem.parse(i)) }); }
  /** Ticks something off, moves it or lets it go. */
  async setPlanItem(id: string, state: PlanItem["state"], entry_id: string | null = null): Promise<void> {
    await this.alter((now) => ({ plan: now.plan.map((i) => (i.id === id ? { ...i, state, entry_id } : i)) }));
  }

  // Settings

  settings(): Settings { return this.set; }
  async saveSettings(change: Partial<Settings>): Promise<Settings> {
    const good = Settings.partial().parse(change);
    await this.db.all(async () => {
      const before = await this.db.look("changed");
      await this.db.keep("settings", { ...USUAL, ...(await this.db.look("settings")), ...good });
      await this.db.keep("changed", { n: (before?.n ?? 0) + 1, set: { ...before?.set, ...good } });
    });
    await this.changed([]);
    this.soon();
    return this.set;
  }

  // The person

  /** Setup, medicines, concerns and marks. */
  profile(): Profile { return this.known.profile; }
  async saveProfile(change: Partial<Profile>): Promise<Profile> { await this.save((now) => ({ profile: { ...now.profile, ...Profile.partial().parse(change) } })); return this.known.profile; }
  /** What the coach remembers. Change it with `remember`, `yes` and `forget`, then save what they give back. */
  facts(): Fact[] { return this.known.facts; }
  async saveFacts(facts: Fact[]): Promise<void> { await this.save({ facts: facts.map((f) => Fact.parse(f)) }); }

  /** The questions Taal asks after setup, one a day at most: on which days each was answered or put off. */
  asked(): Readonly<Record<string, readonly string[]>> { return this.known.later; }
  async saveAsked(id: string, day: string): Promise<void> { await this.alter(({ later }) => ({ later: { ...later, [id]: [...(later[id] ?? []), day].slice(-9) } })); }

  /** What the specialists said, and what became of it. */
  council(): Council { return this.known.council; }
  async saveCouncil(change: Partial<Council>): Promise<void> { await this.save((now) => ({ council: { ...now.council, ...Council.partial().parse(change) } })); }
  /** The week of meals the person asked for, or nothing. */
  meals(): PlannedMeal[] { return this.known.meals; }
  async saveMeals(meals: PlannedMeal[]): Promise<void> { await this.save({ meals: meals.map((m) => PlannedMeal.parse(m)) }); }

  // The record

  /** Whose device this is. `local`: nobody's record is joined to it yet. */
  person(): Readonly<Kept["person"]> { return this.whose; }
  /** Set while someone is signed in here, so that the app knows to ask our server about them when it opens. */
  account(): Readonly<Kept["account"]> | null { return this.signed; }
  async saveAccount(account: Kept["account"] | null): Promise<void> {
    await this.db.all(async () => { await (account ? this.db.keep("account", account) : this.db.kept.delete("account")); });
    await this.changed([]);
  }
  /** What is on this device, for asking before it goes anywhere. */
  holds(): { logs: number; things: number; medicines: number; plan: boolean } { return { logs: this.everything.length, things: itemsOf(this.known).size, medicines: this.known.profile.medicines.length, plan: this.known.plan.length > 0 }; }
  /** How many logs and other changes the record hasn't heard of. */
  notSent(): number { return this.open; }
  /** What other devices did to a medicine of this one. */
  news(): readonly News[] { return this.told; }
  /** The person has seen it. */
  async heard(id: string): Promise<void> {
    await this.db.all(async () => { await this.db.keep("news", ((await this.db.look("news")) ?? []).filter((n) => n.id !== id)); });
    await this.changed([]);
  }

  /**
   * Joins this device to someone's record, and starts sending. Only after they are signed in and have said yes to it, and each time the app opens like that.
   * What a guest logged before that goes along, so if the account may hold a record already, ask the person first.
   * Throws if the device holds another person's logs: `leave` has to come before.
   */
  async connect(person_id: string, sender: Sender): Promise<void> {
    await this.db.all(async () => {
      const here = await this.db.look("person");
      if (here!.id !== person_id) {
        if (!here!.local) throw new Error("This device still holds someone else's logs.");
        await this.db.lines.toCollection().modify({ person_id });
      }
      await this.db.keep("person", { id: person_id, local: false });
    });
    this.link = { person: person_id, sender };
    await this.changed();
    this.soon();
  }

  /** Stops talking to the record, for now: signed out by the record, or the yes was taken back. Everything stays here. */
  disconnect() { this.link = null; this.callOff(); this.tell(); }
  connected(): boolean { return this.link !== null; }

  /** Signs this device out and clears it. If something was never sent, it does nothing and says how many, unless told `anyway`. */
  async leave(anyway = false): Promise<{ left: boolean; waiting: number }> {
    const waiting = await this.clear(!anyway);
    return { left: waiting === 0, waiting };
  }

  /** Sends and fetches now. Never throws for a lost signal: what waits is still counted in `waiting`, and is tried again by itself. */
  sync(): Promise<{ sent: number; got: number; waiting: number }> {
    return this.running ??= this.exchange().finally(() => { this.running = null; if (this.again) { this.again = false; this.soon(); } });
  }
  /** How many minutes this phone's clock was ahead of the record's when they last talked (behind, if below 0). New logs are put right by themselves. */
  clockOff(): number { return Math.round((this.drift?.ahead ?? 0) / 60_000); }

  // Your rights

  /** One file with everything, for a spreadsheet. `whole` is false if the record couldn't be reached, so only what is on this device is in it. */
  async download(by = this.link?.sender): Promise<{ name: string; type: string; text: string; whole: boolean }> {
    const { profile: who, facts, council, meals, plan } = this.known;
    const here = { entries: (await this.db.lines.toArray()).filter((l) => l.data), settings: [{ ...this.set }], profile: [flat(who)], concerns: who.concerns, medicines: who.medicines, facts: facts.filter((f) => f.fact), ideas: council.ideas, meals, plan };
    const known = Boolean(by) || !(await this.db.look("person"))!.local;
    // An empty table in the record must not hide what is here.
    const record = by ? await this.patient(by.everything()).then((all) => Object.fromEntries(Object.entries(all).filter(([, rows]) => rows.length)) as typeof all, () => null) : null;
    const sent = new Set(record?.entries?.map((e) => e.id));
    // What the record doesn't hold yet comes from here.
    const tables = record ? { ...here, ...record, entries: [...(record.entries ?? []), ...here.entries.filter((l) => !sent.has(l.id))] } : here;
    return { name: `taal-${dayOf(this.now(), this.zone())}.csv`, type: "text/csv;charset=utf-8", text: toSheet(tables as Parameters<typeof toSheet>[0]), whole: !known || record !== null };
  }

  /** Deletes everything, in the record first and then here. If the record can't be reached it throws and deletes nothing, so nobody is told it is gone when it isn't. */
  async deleteEverything(by = this.link?.sender): Promise<void> {
    if (by) await this.patient(by.deleteEverything());
    else if (!(await this.db.look("person"))!.local) throw new Error("Your record can't be reached, so nothing was deleted. Try again with a signal.");
    await this.clear();
  }

  /**
   * Deletes the record and the sign-in, and keeps everything on this device, as before anyone signed in. The logs from longer ago are fetched first.
   * With no sender the record is gone already, deleted from another device.
   */
  async keepHereOnly(by?: Sender): Promise<void> {
    const me = this.whose.id, older = by ? ((await this.patient(by.everything())).entries ?? []).filter((l) => isLine(l, me)) as unknown as Line[] : [];
    if (by) await this.patient(by.deleteEverything());
    this.disconnect();
    await this.db.all(async () => {
      const had = new Set(await this.db.lines.toCollection().primaryKeys()), id = newId();
      await this.db.lines.bulkAdd(older.filter((l) => !had.has(l.id)).map(({ server_at: _at, ...l }: Line & { server_at?: string }) => l));
      await this.db.lines.toCollection().modify({ person_id: id });
      // If they sign in again one day, all of it is new to that record.
      await this.db.waiting.clear();
      await this.db.waiting.bulkAdd((await this.db.lines.toArray()).sort((a, b) => a.made_at.localeCompare(b.made_at)).map((l) => ({ id: l.id })));
      await this.db.kept.bulkDelete(["mark", "thingsMark", "account"]);
      const stamps = (await this.db.look("stamps")) ?? {}, items = itemsOf(await knownIn(this.db));
      await this.db.keep("stamps", Object.fromEntries(Object.entries(stamps).filter(([key]) => items.has(key)).map(([key, { at }]) => [key, toSend(key, at)])));
      await this.db.keep("changed", { n: Date.now(), set: { ...USUAL, ...(await this.db.look("settings")) } });
      await this.db.keep("person", { id, local: true });
    });
    await this.changed();
  }

  // Inside

  private now() { return realTime(this.phoneClock(), this.drift); }
  private stamp() { return new Date(this.now()).toISOString(); }
  private fresh(person_id: string) { return { id: newId(), person_id, made_at: this.stamp(), replaces: null as string | null, gone: false }; }

  /**
   * Saves a change made from what is on the screen. Only the difference goes in, thing by thing: a medicine that came from another device
   * a moment ago, and isn't in the list this change was made from, stays.
   */
  private save(make: Partial<Known> | ((now: Known) => Partial<Known>)) {
    const seen = this.known, changes = changesBetween(itemsOf(seen), itemsOf({ ...seen, ...(typeof make === "function" ? make(seen) : make) }));
    return this.alter(() => changes);
  }
  private async alter(make: (now: Known) => Partial<Known> | Items) {
    await this.db.all(async () => {
      const now = await knownIn(this.db), made = make(now);
      await this.put(made instanceof Map ? made : changesBetween(itemsOf(now), itemsOf({ ...now, ...made })));
    });
    await this.changed([]);
    this.soon();
  }
  /** Inside a step of the tables: puts these things in, each with the time it changed. */
  private async put(changes: Items) {
    if (!changes.size) return;
    const was = await knownIn(this.db), stamps = { ...(await this.db.look("stamps")) }, clock = this.now();
    for (const key of changes.keys()) stamps[key] = toSend(key, after(clock, stamps[key]));
    await keepKnown(this.db, was, withChanges(was, changes));
    await this.db.keep("stamps", stamps);
  }

  /** Adds one line to the device and to the waiting line, in one step. */
  private async write(make: (person_id: string) => Promise<Line | null>): Promise<Line | null> {
    const days: string[] = [];
    const line = await this.db.all(async () => {
      const made = await make((await this.db.look("person"))!.id);
      if (!made) return null;
      if (!made.gone) entryIn(made);
      await this.db.lines.add(made);
      await this.db.waiting.add({ id: made.id });
      const empty = made.replaces ? emptied(await this.db.versionsOf(made.id)) : [];
      await this.db.lines.bulkPut(empty);
      days.push(made.day, ...empty.map((l) => l.day));
      return made;
    });
    if (line) { await this.changed(days); this.soon(); }
    return line;
  }

  /** Empties the device and starts it again as a new guest's. With `onlyIfSent`, does nothing while something still waits, and says how many. */
  private async clear(onlyIfSent = false): Promise<number> {
    const waiting = await this.db.all(async () => {
      const waiting = onlyIfSent ? await this.db.waiting.count() + Object.values((await this.db.look("stamps")) ?? {}).filter((s) => s.waiting).length : 0;
      if (waiting) return waiting;
      await Promise.all([this.db.lines.clear(), this.db.waiting.clear(), this.db.plan.clear(), this.db.kept.clear()]);
      await this.db.keep("person", { id: newId(), local: true });
      return 0;
    });
    if (waiting) return waiting;
    this.link = null; this.callOff();
    await this.changed();
    return 0;
  }

  /** After a change: brings the copy in memory up to date, then tells the screens and the other tabs. No days given means all of them. */
  private async changed(days?: string[]) { await this.read(days); this.tabs?.postMessage(days ?? null); }
  /** One read after another, so that an older one can never land on top of a newer one. */
  private read(days?: string[]): Promise<void> {
    const next = this.reading.then(() => this.readNow(days));
    this.reading = next.catch(() => {});
    return next;
  }
  private async readNow(days?: string[]) {
    const { lines, waiting, known, open, settings, drift, person, account, news } = await this.db.transaction("r", [this.db.lines, this.db.waiting, this.db.plan, this.db.kept], async () => {
      const lines = await (days ? this.db.lines.where("day").anyOf(days) : this.db.lines).toArray();
      const waiting = await (days ? this.db.waiting.where("id").anyOf(lines.map((l) => l.id)) : this.db.waiting).toArray();
      const open = await this.db.waiting.count() + Object.values((await this.db.look("stamps")) ?? {}).filter((s) => s.waiting).length;
      return { lines, waiting, open, known: await knownIn(this.db), settings: await this.db.look("settings"), drift: await this.db.look("drift"), person: await this.db.look("person"), account: await this.db.look("account"), news: await this.db.look("news") };
    });
    for (const day of days ?? [...this.lines.keys()]) { for (const l of this.lines.get(day) ?? []) this.unsent.delete(l.id); this.lines.delete(day); }
    for (const l of lines) { const own = this.lines.get(l.day); if (own) own.push(l); else this.lines.set(l.day, [l]); }
    for (const w of waiting) this.unsent.add(w.id);
    this.arrange();
    this.known = known;
    this.open = open;
    this.set = { ...USUAL, ...settings };
    if (person) this.whose = person;
    this.signed = account ?? null;
    this.told = news ?? [];
    this.drift = drift;
    this.today_ = null;
    this.tell();
  }
  /** Sorts what is in memory into days. A day where nothing changed keeps the very same list, so its screen isn't drawn again. */
  private arrange() {
    const byDay = new Map<string, Entry[]>();
    this.everything = current([...this.lines.values()].flat()).sort((a, b) => a.happened_at.localeCompare(b.happened_at));
    for (const e of this.everything) { const own = byDay.get(e.day); if (own) own.push(e); else byDay.set(e.day, [e]); }
    const before = this.days;
    this.days = new Map([...byDay].map(([day, entries]) => {
      const waiting = new Set(entries.map((e) => e.id).filter((id) => this.unsent.has(id)));
      const key = [entries[0].person_id, ...entries.map((e) => e.id), "waiting", ...waiting].join(), old = before.get(day);
      return [day, old?.key === key ? old : { entries, waiting, key }];
    }));
  }
  private tell() { for (const tell of [...this.tellers]) tell(); }

  private soon() { if (!this.link) return; if (this.running) this.again = true; else this.sync().catch((e) => this.trouble(e)); }
  private async exchange() {
    const link = this.link;
    let sent = 0, got = 0;
    if (link && this.signal.online()) {
      const { person: me, sender } = link;
      this.callOff();
      const patient: Exchange = { send: (l) => this.patient(sender.send(l)), since: (m) => this.patient(sender.since(m)), share: (c, m) => this.patient(sender.share(c, m)), settings: (c) => this.patient(sender.settings(c)) };
      try {
        await sendWaiting(this.db, patient, me, async (days, n) => { sent += n; await this.changed(days); });
        const now = await fetchNew(this.db, patient, me, async (days, n) => { got += n; await this.changed(days); });
        const seen = Date.parse(now);
        if (Number.isNaN(seen)) throw new Error("The record didn't say what time it is.");
        await this.db.keep("drift", { seen, ahead: this.phoneClock() - seen });
        await shareThings(this.db, patient, me, () => this.now(), () => this.changed([]));
        await shareSettings(this.db, patient, me);
        await this.changed(await letGo(this.db, now, this.zone()));
        this.tries = 0;
      } catch (e) {
        if (!(e instanceof Stopped) && this.link === link) { this.trouble(e); this.tryLater(); }
      }
    }
    return { sent, got, waiting: await this.db.waiting.count() };
  }
  /** Waits longer each time, up to 5 minutes, and not exactly as long as every other phone. Counts seconds gone by, so a wrong clock changes nothing. */
  private tryLater() {
    this.again = false;
    const pause = Math.min(LONGEST_PAUSE, FIRST_PAUSE * 2 ** this.tries++);
    this.callOff = this.later(pause * (0.5 + Math.random() / 2), () => this.soon());
  }
  /** A call that never answers, as in a tunnel, must not hold up the waiting line for ever. */
  private patient<T>(asked: Promise<T>): Promise<T> {
    return new Promise((yes, no) => { const callOff = this.later(PATIENCE, () => no(new Error("No answer in time."))); asked.then(yes, no).finally(callOff); });
  }
}
