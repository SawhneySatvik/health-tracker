import { dayOf, newId, realTime, type Drift } from "./day.ts";
import { DATA, Entry, type DataOf, type Kind, type Store } from "./entry.ts";
import { fetchNew, letGo, sendWaiting, shareSettings, Stopped, type Exchange } from "./exchange.ts";
import { current, emptied, entryIn, newest, type Line } from "./line.ts";
import { Fact } from "./facts.ts";
import { Council, PlannedMeal, QUIET } from "./council.ts";
import { PlanItem, type Today } from "./plan.ts";
import { NOBODY, Profile } from "./profile.ts";
import { browserSignal, type Sender, type Signal } from "./sender.ts";
import { Settings, USUAL } from "./settings.ts";
import { toSheet } from "./sheet.ts";
import { STEPS, Tables, type Engine, type Step } from "./tables.ts";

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
  private plan: PlanItem[] = [];
  private set: Settings = USUAL;
  private who: Profile = NOBODY;
  private known: Fact[] = [];
  private said: Council = QUIET;
  private askedOnce: Record<string, string[]> = {};
  private eats: PlannedMeal[] = [];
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
      const ids = new Set(log.map((l) => l.id));
      await this.db.plan.filter((i) => i.entry_id !== null && ids.has(i.entry_id)).modify({ state: "to_do", entry_id: null });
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
    const [next = null, ...later] = this.plan.filter((i) => i.day === day && i.state === "to_do");
    return this.today_ = { day, done: this.day(day), next, later };
  }
  /** The whole plan on this device, in order. */
  week(): PlanItem[] { return this.plan; }
  /** Every log on this device, oldest first, as it stands now. */
  all(): Entry[] { return this.everything; }
  /** Puts this week's plan on the device, in the order given, in place of the one before. */
  async savePlan(items: PlanItem[]): Promise<void> {
    const good = items.map((i, n) => ({ ...PlanItem.parse(i), n }));
    await this.db.all(async () => { await this.db.plan.clear(); await this.db.plan.bulkAdd(good); });
    await this.changed([]);
  }
  /** Ticks something off, moves it or lets it go. On this device only: the record hears of it once plans are sent too. */
  async setPlanItem(id: string, state: PlanItem["state"], entry_id: string | null = null): Promise<void> {
    await this.db.plan.update(id, { state, entry_id });
    await this.changed([]);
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

  /** Setup, medicines, concerns and marks. On this device only, until a record is joined. */
  profile(): Profile { return this.who; }
  async saveProfile(change: Partial<Profile>): Promise<Profile> {
    const good = Profile.partial().parse(change);
    await this.db.all(async () => { await this.db.keep("profile", { ...NOBODY, ...(await this.db.look("profile")), ...good }); });
    await this.changed([]);
    return this.who;
  }
  /** What the coach remembers. Change it with `remember`, `yes` and `forget`, then save what they give back. */
  facts(): Fact[] { return this.known; }
  async saveFacts(facts: Fact[]): Promise<void> {
    const good = facts.map((f) => Fact.parse(f));
    await this.db.all(async () => { await this.db.keep("facts", good); });
    await this.changed([]);
  }

  /** The questions Taal asks after setup, one a day at most: on which days each was answered or put off. */
  asked(): Readonly<Record<string, readonly string[]>> { return this.askedOnce; }
  async saveAsked(id: string, day: string): Promise<void> {
    await this.db.all(async () => { const all = (await this.db.look("later")) ?? {}; await this.db.keep("later", { ...all, [id]: [...(all[id] ?? []), day].slice(-9) }); });
    await this.changed([]);
  }

  /** What the specialists said, and what became of it. */
  council(): Council { return this.said; }
  async saveCouncil(change: Partial<Council>): Promise<void> {
    const good = Council.partial().parse(change);
    await this.db.all(async () => { await this.db.keep("council", { ...QUIET, ...(await this.db.look("council")), ...good }); });
    await this.changed([]);
  }
  /** The week of meals the person asked for, or nothing. */
  meals(): PlannedMeal[] { return this.eats; }
  async saveMeals(meals: PlannedMeal[]): Promise<void> {
    const good = meals.map((m) => PlannedMeal.parse(m));
    await this.db.all(async () => { await this.db.keep("meals", good); });
    await this.changed([]);
  }

  // The record

  /**
   * Joins this device to someone's record, and starts sending. Call it after signing in, and each time the app opens signed in.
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

  /** Signs this device out and clears it. If some logs were never sent, it does nothing and says how many, unless told `anyway`. */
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
  async download(): Promise<{ name: string; type: string; text: string; whole: boolean }> {
    const here = { entries: (await this.db.lines.toArray()).filter((l) => l.data), settings: [{ ...this.set }], profile: [flat(this.who)], concerns: this.who.concerns, medicines: this.who.medicines, facts: this.known.filter((f) => f.fact), ideas: this.said.ideas, meals: this.eats, plan: await this.db.plan.toArray() };
    const known = !(await this.db.look("person"))!.local;
    const record = known && this.link ? await this.patient(this.link.sender.everything()).catch(() => null) : null;
    const sent = new Set(record?.entries?.map((e) => e.id));
    // What the record doesn't hold yet comes from here.
    const tables = record ? { ...here, ...record, entries: [...(record.entries ?? []), ...here.entries.filter((l) => !sent.has(l.id))] } : here;
    return { name: `taal-${dayOf(this.now(), this.zone())}.csv`, type: "text/csv;charset=utf-8", text: toSheet(tables as Parameters<typeof toSheet>[0]), whole: !known || record !== null };
  }

  /** Deletes everything, in the record first and then here. If the record can't be reached it throws and deletes nothing, so nobody is told it is gone when it isn't. */
  async deleteEverything(): Promise<void> {
    if (!(await this.db.look("person"))!.local) {
      if (!this.link) throw new Error("Your record can't be reached, so nothing was deleted. Try again with a signal.");
      await this.patient(this.link.sender.deleteEverything());
    }
    await this.clear();
  }

  // Inside

  private now() { return realTime(this.phoneClock(), this.drift); }
  private stamp() { return new Date(this.now()).toISOString(); }
  private fresh(person_id: string) { return { id: newId(), person_id, made_at: this.stamp(), replaces: null as string | null, gone: false }; }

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

  /** Empties the device and starts it again as a new guest's. With `onlyIfSent`, does nothing while logs still wait, and says how many. */
  private async clear(onlyIfSent = false): Promise<number> {
    const waiting = await this.db.all(async () => {
      const waiting = onlyIfSent ? await this.db.waiting.count() : 0;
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
    const { lines, waiting, plan, settings, profile, facts, council, meals, later, drift } = await this.db.transaction("r", [this.db.lines, this.db.waiting, this.db.plan, this.db.kept], async () => {
      const lines = await (days ? this.db.lines.where("day").anyOf(days) : this.db.lines).toArray();
      const waiting = await (days ? this.db.waiting.where("id").anyOf(lines.map((l) => l.id)) : this.db.waiting).toArray();
      return { lines, waiting, plan: await this.db.plan.toArray(), settings: await this.db.look("settings"), profile: await this.db.look("profile"), facts: await this.db.look("facts"), council: await this.db.look("council"), meals: await this.db.look("meals"), later: await this.db.look("later"), drift: await this.db.look("drift") };
    });
    for (const day of days ?? [...this.lines.keys()]) { for (const l of this.lines.get(day) ?? []) this.unsent.delete(l.id); this.lines.delete(day); }
    for (const l of lines) { const own = this.lines.get(l.day); if (own) own.push(l); else this.lines.set(l.day, [l]); }
    for (const w of waiting) this.unsent.add(w.id);
    this.arrange();
    this.plan = plan.sort((a, b) => a.n - b.n).map(({ n: _n, ...i }) => i);
    this.set = { ...USUAL, ...settings };
    this.who = { ...NOBODY, ...profile };
    this.known = facts ?? [];
    this.said = { ...QUIET, ...council };
    this.eats = meals ?? [];
    this.askedOnce = later ?? {};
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
      const patient: Exchange = { send: (l) => this.patient(sender.send(l)), since: (m) => this.patient(sender.since(m)), settings: (c) => this.patient(sender.settings(c)) };
      try {
        await sendWaiting(this.db, patient, me, async (days, n) => { sent += n; await this.changed(days); });
        const now = await fetchNew(this.db, patient, me, async (days, n) => { got += n; await this.changed(days); });
        const seen = Date.parse(now);
        if (Number.isNaN(seen)) throw new Error("The record didn't say what time it is.");
        await this.db.keep("drift", { seen, ahead: this.phoneClock() - seen });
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
