"use client";
// Her buddy, made up like her. It answers in place of our server while the example is open, so nothing is asked of anybody.
import { addDays, dayOf } from "@taal/store";
import type { BuddyAsk, Pair, Room, Shown, Standing, Step, Why } from "@/buddy/shapes";
import { NUDGES_A_DAY, TO_WHO_SHOWS } from "@/buddy/shapes";
import { openTaal, zoneHere } from "@/device/taal";
import front from "../../../content/words/new/front.json";
import { shownNow } from "../shell/languages";
import { sayIn } from "../shell/more";

const id = (n: number) => `0e8a7f8e-3f5c-4c55-9a57-1f2f0c1d0b0${n}`;
let pair: Pair | null = null, over = false;

async function made(): Promise<Pair> {
  const say = sayIn(front, shownNow()), zone = zoneHere(), today = dayOf(new Date(), zone), store = await openTaal(), { shownOf } = await import("@/device/buddy");
  const mine = shownOf(store.all(), store.week(), new Date(), zone), cheers = 2;
  const me = store.profile().name ?? say("example.name"), other = say("example.friend");
  const seen_as: Shown = { name: me, day: today, today: mine.days.find((d) => d.day === today)?.what ?? "not_yet", week: mine.days.filter((d) => d.day <= today), cheers, quiet: false };
  const them: Shown = { name: other, day: today, today: "moved", week: [6, 5, 3, 2, 0].map((ago) => ({ day: addDays(today, -ago), what: ago === 3 ? "rest" as const : "moved" as const })), quiet: false };
  return {
    side: "person", state: "on", me, other, until: new Date(Date.now() + 90 * 86_400_000).toISOString(), mine: { shares: true, shows: ["week", "cheers"], quiet_ok: true }, app: true, seen_as, them,
    nudges: [{ id: id(1), what: "here", day: today, seen: false }, { id: id(2), what: "proud", day: addDays(today, -2), seen: true }], left: NUDGES_A_DAY, can: [...TO_WHO_SHOWS, "thanks"],
  };
}
const standing = (): Standing => ({ in: true, agreed: true, pair, ended: false });

let mine: number | null = null, start: number | null = null;
/** They are always there, and ready two seconds after you are. */
function room(step: Step): Room {
  const now = Date.now(), theirs = 2_000;
  if (step === "ready") { mine = now; start = null; } else if (step !== "here") { mine = null; if (step === "leave") start = null; }
  if (mine !== null && now > mine + theirs) { start = now + 6_000; mine = null; }
  return { now, start, me: { ready: mine !== null }, them: { here: true, ready: false } };
}
/** The same answers as /api/buddy and /api/together, for this one made-up pair. Anything else is closed here. */
export async function answer(path: string, ask?: object): Promise<{ ok: unknown } | { why: Why }> {
  if (path === "/api/together") return { ok: room((ask as { do: Step }).do) };
  if (!path.startsWith("/api/buddy")) return { why: "closed" };
  if (!over) pair ??= await made();
  const a = ask as BuddyAsk | undefined, p = pair;
  if (!a || !p) return a ? { why: "none" } : { ok: standing() };
  if (a.do === "nudge") { if (!p.left) return { why: "enough" }; pair = { ...p, left: p.left - 1 }; }
  else if (a.do === "seen") pair = { ...p, nudges: p.nudges.map((n) => (a.ids.includes(n.id) ? { ...n, seen: true } : n)) };
  else if (a.do === "change") {
    const mine = { shares: a.shares ?? p.mine.shares, shows: a.shows ?? p.mine.shows, quiet_ok: a.quiet_ok ?? p.mine.quiet_ok }, full = (await made()).seen_as!, has = (x: Pair["mine"]["shows"][number]) => mine.shows.includes(x);
    pair = { ...p, mine, seen_as: mine.shares ? { name: full.name, day: full.day, today: full.today, quiet: false, ...(has("week") && { week: full.week }), ...(has("cheers") && { cheers: full.cheers }), ...(has("plan") && { plan: [] }), ...(has("last") && { last: null }) } : null };
  }
  else if (a.do === "stop") { pair = null; over = true; }
  else if (a.do === "show") return { ok: { kept: true } };
  else return { why: "closed" };
  return { ok: standing() };
}
