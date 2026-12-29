"use client";
import type { Sign } from "@taal/rules";
import { addDays, dayOf, DAYS_KEPT, marksNow, overUntil, type DeviceStore, type Entry, type PlanItem, type Profile } from "@taal/store";
import { useEffect, useSyncExternalStore } from "react";
import type { z } from "zod";
import { closerOf } from "@/buddy/closer";
import { ABOUT_MOVING, isClose, isSpoken, type Nudge, type Show, type Spoken } from "@/buddy/lists";
import type { BuddyAsk, Came, Closer, Invited, Pair, Standing, Why } from "@/buddy/shapes";
import { askServer } from "@/screens/buddy/ask";
import { shownNow } from "@/screens/shell/languages";
import { SWITCHES } from "@/switches";
import { inExample } from "./example";
import { holdNow, keepHold, quietNow, rings, tellWorker, watchHold, type How, type Still } from "./hold";
import { caught, heardAll, openTaal, zoneHere } from "./taal";

// The buddy, as this device sees them. The home page asks this too, so it stays small.
// Someone who isn't signed in makes no request here, except on the buddy's own page.

type Ask<K extends BuddyAsk["do"]> = Extract<BuddyAsk, { do: K }>;
export interface Told { days: Ask<"show">["days"]; plan: string[]; last: string | null }
/** A guess isn't shown to anybody. */
const real = (e: Entry) => !e.gone && e.sure !== "guess";
const didMove = (e: Entry) => real(e) && (e.kind === "workout" || (e.kind === "set" && (e.data.reps ?? 1) > 0));
const isMove = (i: PlanItem) => i.kind === "move" && i.state !== "let_go" && i.state !== "moved";

/**
 * What leaves for every buddy: on which days there was movement or planned rest, which days ahead hold a workout, and the name of the last movement.
 * It looks at nothing else, so nothing else can be in it. A meal, a breath or a mood is not a day moved, as it is for the seven beats.
 * The only other thing that ever leaves is `closerOf` in src/buddy/closer.ts, for what was ticked, and it is asked in one place: `closerNow`.
 */
export function shownOf(entries: readonly Entry[], plan: readonly PlanItem[], now: Date, zone: string): Told {
  const today = dayOf(now, zone), from = addDays(today, -6), moved = new Set(entries.filter(didMove).map((e) => e.day));
  const rests = (day: string) => { const mine = plan.filter((i) => i.day === day); return mine.length > 0 && !mine.some((i) => i.kind === "move"); };
  const days = Array.from({ length: 14 }, (_, n) => addDays(from, n)).flatMap((day): Told["days"] => (day <= today && moved.has(day) ? [{ day, what: "moved" }] : rests(day) ? [{ day, what: "rest" }] : []));
  const last = entries.filter((e): e is Entry<"set"> => e.kind === "set" && didMove(e)).reduce<Entry<"set"> | null>((a, b) => (!a || Date.parse(b.happened_at) >= Date.parse(a.happened_at) ? b : a), null);
  return { days, plan: Array.from({ length: 7 }, (_, n) => addDays(today, n)).filter((day) => plan.some((i) => i.day === day && isMove(i))), last: last?.data.move ?? null };
}

// ---- how things stand

export interface Buddy { /** Null until our server has answered once. */ standing: Standing | null; /** Why it didn't, the last time it was asked. What was known before stays. */ why: Why | null }
let now: Buddy = { standing: null, why: null }, whose: string | null = null;
const tellers = new Set<() => void>(), set = (next: Buddy) => { now = next; tellers.forEach((t) => t()); }, watch = (t: () => void) => { tellers.add(t); return () => void tellers.delete(t); };
const route = () => `/api/buddy?language=${shownNow()}`;
const signed = (s: DeviceStore) => inExample() || Boolean(s.account() || !s.person().local);
const pairOf = (s: Standing | null): Pair | null => (s?.in ? s.pair : null);

let fresh = new Set<string>(), raw: Standing | null = null, news = false, opened: DeviceStore | null = null;
/**
 * What is shown of it. "Shall we move a little?" isn't shown or said to somebody who was told to be still, until they have moved again. It waits.
 * Until the marks of their other devices are here nobody knows, so it waits for those as well.
 */
function calm(): Standing | null {
  if (!raw?.in || !raw.pair) return raw;
  const nudges = !news || isStill(opened) ? raw.pair.nudges.filter((n) => !ABOUT_MOVING.includes(n.what)) : raw.pair.nudges;
  for (const n of nudges) if (!n.seen) fresh.add(n.id);
  return nudges.length === raw.pair.nudges.length ? raw : { ...raw, pair: { ...raw.pair, nudges } };
}
/** Something about the quiet, or about their days, has changed. */
function calmAgain() { const standing = calm(); if (pairOf(standing)?.nudges.length !== pairOf(now.standing)?.nudges.length) set({ ...now, standing }); }
watchHold(() => set({ ...now, standing: calm() }));
function settle(said: Standing) {
  raw = said; const standing = calm()!, pair = pairOf(standing);
  // A link that somebody has taken, or that is no more, isn't kept.
  if (standing.in && pair?.state !== "asked") keepLink(null);
  if (!pair) { fresh = new Set(); sent = ""; }
  set({ standing, why: null });
  // From the invitation on, so that the real day stands there at their yes, also when this device is off by then. Our server shows it to nobody before that.
  if (pair?.mine.shares && !sent) void sendShown();
}
let asked = 0, answered = 0;
/** Looks at how things stand. `ask` says something first. Gives back why it didn't work, or null. */
async function talk(ask?: BuddyAsk): Promise<Why | null> {
  const s = await openTaal().catch(() => null), id = s?.person().id ?? null;
  if (id !== whose) { whose = id; raw = null; set({ standing: null, why: null }); }
  opened = s; if (!news) void heardAll().then(() => { news = true; calmAgain(); });
  const turn = ++asked, a = await askServer<Standing>(route(), ask);
  // something asked later has been answered already, so this one is old news
  if (turn < answered) return "why" in a ? a.why : null;
  answered = turn;
  if ("why" in a) { if (!ask || a.why === "away" || a.why === "out") set({ ...now, why: a.why }); if (a.why === "none") void talk(); return a.why; }
  settle(a.ok); return null;
}
export const lookBuddy = () => talk();

const EVERY = 30_000;
/**
 * The two of you. `here`: this is the buddy's own page, so it looks at once and then every half minute while the page is in front.
 * Other pages look once, and only where someone is signed in.
 */
export function useBuddy(here = false): Buddy {
  const it = useSyncExternalStore(watch, () => now, () => NOBODY);
  useEffect(() => {
    if (!SWITCHES.buddy) return;
    if (here) pages++;
    const look = async () => { if (document.visibilityState === "hidden") return; const s = await openTaal().catch(() => null); if (here || (s && signed(s))) await talk(); };
    void look();
    const timer = here ? setInterval(() => void look(), EVERY) : undefined; addEventListener("focus", look); addEventListener("online", look);
    return () => { if (here) pages--; clearInterval(timer); removeEventListener("focus", look); removeEventListener("online", look); };
  }, [here]);
  return it;
}
const NOBODY: Buddy = { standing: null, why: null };
/** How many of the buddy's own pages are open. They show what the other one sees, so they look again when that has changed. */
let pages = 0;

// ---- what can be done

const LINK = "taal.buddy.link";
/** The token of an invitation nobody has answered yet, so that the link can be sent again. The server can't say it a second time. */
export const linkToken = (): string | null => { try { return localStorage.getItem(LINK); } catch { return null; } };
function keepLink(token: string | null) { if (inExample()) return; try { if (token) localStorage.setItem(LINK, token); else localStorage.removeItem(LINK); } catch { /* a private window: the link is on the page until it closes */ } held = token; }
let held: string | null = null;
export const linkNow = () => { const token = held ?? linkToken(); return token ? `${location.origin}/with#${token}` : null; };

async function invited(ask: Ask<"invite"> | Ask<"again">): Promise<Why | null> {
  const a = await askServer<z.infer<typeof Invited>>(route(), ask); if ("why" in a) return a.why;
  settle(a.ok.standing); keepLink(a.ok.token); tellers.forEach((t) => t()); return null;
}
export const invite = (o: { me: string; other: string; shows: Ask<"invite">["shows"]; quiet_ok: boolean }) => invited({ do: "invite", me: o.me, ...(o.other.trim() && { other: o.other }), shows: o.shows, quiet_ok: o.quiet_ok, language: shownNow(), zone: zoneHere() });
export const newLink = () => invited({ do: "again" });
/** Something newly switched on is empty on the server until this device has sent it, so it goes at once. */
export async function changeBuddy(o: Omit<Ask<"change">, "do">): Promise<Why | null> {
  const why = await talk({ do: "change", ...o }); if (!why && (o.shows || o.tick || o.shares)) { sent = ""; await sendShown(); } return why;
}
export const nudgeBuddy = (what: Nudge) => talk({ do: "nudge", what });
export const stopBuddy = () => talk({ do: "stop" });
export const takeWith = (token: string, me: string) => talk({ do: "take", token, me, shares: true, shows: [], quiet_ok: false, zone: zoneHere() });

let going = false, tellGoing = () => {}, table: Promise<ReadonlySet<string>> | null = null;
/** For the page with the workout: it has begun, or it is over, in whatever way. That it is over is all that is ever said. */
export function moving(on: boolean) { if (going === on) return; going = on; tellGoing(); }
/** The ids of our own table of dishes. The browser keeps it. */
const dishes = () => (table ??= fetch("/api/food/en").then(async (r) => { const all = r.ok && Object.keys(((await r.json()) as { dishes: object }).dishes); if (!all || !all.length) throw new Error("No dishes."); return new Set(all); }).catch((e) => { table = null; throw e; }));
/** How often "going on now" is said again. Our database forgets it after ten minutes, so a page that was simply closed is soon not going on either. */
const STILL_ON = 4 * 60_000;
/**
 * The four of today, for whoever was let a little closer. Undefined, and nothing of it is even looked at, unless the switch is on, the buddy has said yes, and one of the four is ticked.
 * After a danger sign, or while it is quiet, a workout isn't "going on": it has ended like any other, and nothing says why.
 */
async function closerNow(s: DeviceStore, pair: Pair): Promise<Closer | undefined> {
  const ticked = pair.mine.shows.filter(isClose); if (!SWITCHES.close || pair.state !== "on" || !pair.mine.shares || !ticked.length) return undefined;
  const known = ticked.includes("meals") ? await dishes().catch(() => undefined) : null;
  // Without the table a dish can't be told from somebody's own words, so all of it waits for the next time.
  if (known === undefined) return undefined;
  return closerHere(ticked, s.profile(), s.all(), (id) => known?.has(id) ?? false);
}
/** The same for the picture before a tick: what would leave this device right now. */
export function closerHere(ticked: readonly Show[], profile: Profile, entries: readonly Entry[], dish: (id: string) => boolean): Closer {
  const at = new Date(); return closerOf(ticked, { entries, medicines: profile.medicines, dish, now: at, zone: zoneHere(), on: going && !hushed(profile, at) });
}

let sent = "", sending: Promise<unknown> = Promise.resolve();
/**
 * Sends what the buddy may see, if there is a buddy, they may see something, and it is different from the last time. True when something went.
 * `keepShown` calls it by itself after a sync, a log, or one taken back.
 */
export function sendShown(): Promise<boolean> {
  const next = sending.then(async () => {
    if (!SWITCHES.buddy) return false;
    const s = await openTaal(); if (!signed(s)) return false;
    if (!now.standing || whose !== s.person().id) await talk();
    const build = async () => {
      const pair = pairOf(now.standing); if (!pair?.mine.shares) return null;
      const { days, plan, last } = shownOf(s.all(), s.week(), new Date(), zoneHere()), { shows } = pair.mine;
      const closer = await closerNow(s, pair), body: Ask<"show"> = { do: "show", days, ...(shows.includes("plan") && { plan }), ...(shows.includes("last") && { last }), ...(closer && { closer }), zone: zoneHere() };
      // "Going on now" has to be said again, so for as long as it is, the same words count as new every few minutes.
      const text = pair.until + JSON.stringify(body) + (closer?.workout?.on ? Math.floor(Date.now() / STILL_ON) : ""); return text === sent ? null : { body, text };
    };
    let next = await build();
    // One of the four may have been taken back in another tab, or on another device, or there is somebody new. So before anything of them leaves, this looks once more, and puts it together anew.
    if (next?.body.closer) next = (await talk()) ? null : await build();
    if (!next) return false; const { body, text } = next;
    const a = await askServer<{ kept: boolean }>(route(), body); if ("why" in a) return false;
    sent = text; if (a.ok.kept && pages) await talk(); return a.ok.kept;
  }).catch(() => false);
  sending = next; return next;
}

const SOON = 2_500;
/** Once, when Taal opens: from then on the buddy and the notifications hear of every change by themselves, a moment after it. */
export function keepShown(s: DeviceStore): () => void {
  if (!rings()) return () => {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  const go = async () => {
    // What their other devices did comes first, or this one would speak for days that it doesn't know yet.
    await caught(); await keepStill(s).catch(() => {}); tellQuiet(s); if (!signed(s)) return;
    void sendShown(); void sendHold(); void spareRing(s); if (SWITCHES.push) void import("./push").then((p) => p.keepPush(s, daysFor(s), stillOf(s) !== null)).catch(() => {});
  };
  const soon = () => { clearTimeout(timer); timer = setTimeout(() => void go(), SOON); }, off = s.watch(() => { calmAgain(); soon(); }); opened = s;
  // While a workout is going on, and as the day turns, nothing may be logged for a while. So it looks once a minute, only where something of the day is shown, and sends only what is new.
  const again = SWITCHES.close ? setInterval(() => { if (pairOf(now.standing)?.mine.shows.some(isClose)) void sendShown(); }, 60_000) : undefined;
  tellGoing = () => { if (pairOf(now.standing)?.mine.shows.includes("workout")) soon(); };
  soon(); addEventListener("online", soon);
  return () => { clearTimeout(timer); clearInterval(again); tellGoing = () => {}; off(); removeEventListener("online", soon); };
}

// ---- nudges that came in, and the days when none is shown

/** After chest pain or fainting nothing about moving may ring until they have moved again. After any other sign it is quiet until it is over. */
export const holdOf = (sign: Sign): How => (sign === "emergency" ? "until_moved" : "today");
/** The first movement after the quiet, as far as its log is still on this device. */
const moveAfter = (s: DeviceStore, until: string) => s.all().find((e) => didMove(e) && Date.parse(e.happened_at) >= Date.parse(until))?.day;
const daysAgo = (n: number) => addDays(dayOf(new Date(), zoneHere()), -n);
/** Logs leave a device after two weeks. For a day that long ago, what was written down then counts. Two days less, for a clock that is wrong. */
const longAgo = (day?: string) => day !== undefined && day < daysAgo(DAYS_KEPT - 2);
type Stay = Still & { kind: "still" };
/** Whether they were told to be still: here, or on another of their devices, because the mark comes along with the person. The newest counts, and of two alike the mark, which knows more. */
function stillOf(s: DeviceStore | null): Still | null {
  const mark = s?.profile().marks.find((m): m is Stay => m.kind === "still" && m.until !== null), mine = holdNow()?.still;
  return mine && !(mark && Date.parse(mark.until) >= Date.parse(mine.until)) ? mine : mark ?? null;
}
/** That, and not moved since. It is worked out anew each time, so a movement that is taken back brings the quiet back. */
const isStill = (s: DeviceStore | null) => { const x = stillOf(s); return x !== null && !longAgo(x.moved) && !(s && moveAfter(s, x.until)); };

/** Writes down on which day they moved again, or that they took it back, here and on the person. What was over sixty days ago goes. */
async function keepStill(s: DeviceStore): Promise<void> {
  const h = holdNow(), was = stillOf(s); if (!was) { if (h && !quietNow()) keepHold(null); return; }
  const day = longAgo(was.moved) ? was.moved : moveAfter(s, was.until), now = day && day < daysAgo(60) ? null : { until: was.until, ...(day && { moved: day }) };
  const same = (x?: Still) => (now ? x?.until === now.until && x.moved === now.moved : !x);
  if (h?.still && !same(h.still)) { const { still: _old, ...rest } = h; keepHold({ ...rest, ...(now && { still: now }) }); }
  const marks = s.profile().marks, mark = marks.find((m) => m.kind === "still") as Stay | undefined;
  if (!same(mark)) await s.saveProfile({ marks: [...marks.filter((m) => m !== mark), ...(now ? [{ kind: "still" as const, ...now }] : [])] });
}
/** The worker of the notifications can't look at any of this, so it hears the two times. As long as they are to be still the second one lies far ahead, and moves on each time Taal is open. */
function tellQuiet(s: DeviceStore | null) {
  const until = Math.max(0, ...[holdNow()?.until, ...(s?.profile().marks ?? []).filter((m) => m.kind === "quiet" || m.kind === "today_over").map((m) => m.until)].map((t) => (t ? Date.parse(t) : 0)));
  tellWorker(until > Date.now() ? new Date(until).toISOString() : null, isStill(s) ? new Date(Date.now() + 60 * 86_400_000).toISOString() : null);
}
/** The days as our server hears them for what it rings. One in the hours that were still quiet doesn't count as having moved again, and our server knows only days. */
function daysFor(s: DeviceStore): Told["days"] {
  const { days } = shownOf(s.all(), s.week(), new Date(), zoneHere()), from = isStill(s) && dayOf(stillOf(s)!.until, zoneHere());
  return from ? days.filter((d) => d.what !== "moved" || d.day < from) : days;
}

/** The reminder call hears of a day that is done, and of a danger sign, in the same moment. That there are to be none at all is said only by the device where the sign came: another one may not know yet that they have moved. */
export async function spareRing(s: DeviceStore): Promise<void> {
  if (!SWITCHES.ring || inExample() || !signed(s)) return; const at = new Date(), zone = zoneHere(), mine = holdNow()?.still;
  await import("./ring").then((r) => r.keepRing(shownOf(s.all(), s.week(), at, zone).days, mine && isStill(s) ? mine.until : null, hushed(s.profile(), at), dayOf(at, zone))).catch(() => {});
}
/** Whether the calls have to stay off, for the page about them. */
export const ringHeld = (s: DeviceStore) => isStill(s);
/** Whoever comes next on this device doesn't inherit it. */
export function forgetHold() { if (inExample()) return; keepHold(null); tellWorker(null, null); }
/** For every place that hears a danger sign, right after `markDanger`. It never throws and nothing has to wait for it. Without signal it is sent later. */
export function holdFor(sign: Sign): void {
  if (!rings() || inExample()) return;
  try {
    const was = holdNow(), until = overUntil(new Date(), zoneHere()), how = holdOf(sign), still = how === "until_moved" ? { until } : was?.still;
    if (was && !was.tell && was.until === until && was.still?.until === still?.until) return;
    keepHold({ until, ...(still && { still }), tell: was?.tell === "until_moved" ? was.tell : how }); tellQuiet(opened); void sendHold(); if (SWITCHES.ring) void openTaal().then(spareRing).catch(() => {});
  } catch { /* nothing here may stand in the way of the danger screen */ }
}
/** Tries again what didn't get through. What is over by now isn't sent any more. */
export async function sendHold(): Promise<void> {
  const h = holdNow(); if (!SWITCHES.push || !h?.tell || inExample()) return;
  const s = await openTaal().catch(() => null), how: How | null = h.tell === "until_moved" && isStill(s) ? "until_moved" : quietNow() ? "today" : null;
  if (!how) { if (!h.still) keepHold(null); return; }
  if (!s || !signed(s)) return;
  const a = await askServer("/api/push", { do: "hold", how }), later = holdNow();
  if (later && later.tell === h.tell && later.until === h.until && ("ok" in a || a.why === "closed")) { const { tell: _heard, ...rest } = later; keepHold(rest); }
}
/** Our server keeps a hold only for somebody who has notifications. Whoever switches the first one on after a danger sign would be told to move, so it is said again then, unless they have moved since. */
export async function holdAgain(): Promise<void> { const h = holdNow(); if (!h) return; keepHold({ ...h, tell: h.still ? "until_moved" : "today" }); await sendHold(); }
/** The quiet after a danger sign, on this device or on another of theirs: no nudge is shown or said. */
export const hushed = (p: Pick<Profile, "marks"> | null, at = new Date()) => quietNow(at) || Boolean(p && marksNow(p.marks, +at).some((m) => m === "quiet" || m === "today_over"));

const said = new Set<string>();
/** The newest nudge this device hadn't seen when it came, for the coach to say. Null when there is none, no buddy, no signal, or a danger sign came today. After saying it: `saidNudge(id)`. */
export async function latestNudge(): Promise<{ id: string; what: Spoken; name: string | null } | null> {
  if (!SWITCHES.buddy) return null;
  const s = await openTaal().catch(() => null); if (!s || !signed(s) || hushed(s.profile())) return null;
  if (!now.standing || whose !== s.person().id) await talk();
  const pair = pairOf(now.standing), n = pair?.nudges.find((x): x is Came & { what: Spoken } => fresh.has(x.id) && !said.has(x.id) && isSpoken(x.what));
  return n && pair ? { id: n.id, what: n.what, name: pair.other } : null;
}
export function saidNudge(id: string) { said.add(id); void sawNudges([id]); }
const told = new Set<string>();
/** Tells our server that these were shown. Each once. */
export async function sawNudges(ids: string[]) {
  const mine = ids.filter((id) => !told.has(id)); if (!mine.length) return;
  mine.forEach((id) => told.add(id));
  if (await talk({ do: "seen", ids: mine })) mine.forEach((id) => told.delete(id));
}
/** The ones that came today and weren't seen before. */
export const freshNudges = (pair: Pair): Came[] => pair.nudges.filter((n) => fresh.has(n.id) || !n.seen);
