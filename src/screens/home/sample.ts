// A made-up day, so the page can be built and judged before there is a real one. The page says "Sample day" while it is used.
import type { Say } from "../shell/words";
import type { ScreenState } from "../shell/state";
import type { Day, Entry, RealmId, Tab } from "./day";

const OPEN = ["open", "open", "open", "open", "open", "open", "open"] as const;

function realms(say: Say): Record<RealmId, Tab[]> {
  return {
    move: [
      { id: "gym", place: "gym", next: say("sample.move.gym"), why: [say("sample.move.gym.why.1"), say("sample.move.gym.why.2")], go: "start", href: "/move" },
      { id: "yoga", place: "temple", next: say("sample.move.yoga"), why: [say("sample.move.yoga.why.1")], go: "begin", href: "/move" },
    ],
    food: [
      { id: "today", place: "thali", next: say("sample.food.today"), why: [], go: "tell" },
      { id: "week", place: "thali", next: say("sample.food.week"), why: [say("sample.food.week.why.1")], go: "week", href: "/progress" },
    ],
    mind: [
      { id: "talk", place: "bank", next: say("sample.mind.talk"), why: [], go: "talk" },
      { id: "breathe", place: "bank", next: say("sample.mind.breathe"), why: [], go: "begin", href: "/move" },
    ],
    health: [
      { id: "sleep", place: "reeds", next: say("sample.health.sleep"), why: [say("sample.health.sleep.why.1"), say("sample.health.sleep.why.2")], go: "sleep", href: "/progress" },
      { id: "medicines", place: "reeds", next: say("sample.health.medicines"), why: [], go: "all", href: "/you" },
      { id: "body", place: "reeds", next: say("sample.health.body"), why: [], go: "add" },
    ],
  };
}

function today(say: Say): Entry[] {
  return [
    { id: "slept", time: "6:10", what: say("sample.today.slept"), realm: "health", done: true },
    { id: "tablet", time: "6:30", what: say("sample.today.tablet"), realm: "health", done: true },
    { id: "poha", time: "7:30", what: say("sample.today.poha"), realm: "food", done: true, guess: true },
    { id: "lunch", time: "1:30", what: say("sample.today.lunch"), realm: "food", done: false, go: "say" },
    { id: "arms", time: "6:00", what: say("sample.today.arms"), realm: "move", done: false, go: "start", href: "/move" },
    { id: "wind_down", time: "9:30", what: say("sample.today.wind_down"), realm: "mind", done: false, go: "start", href: "/move" },
  ];
}

/** Someone's first day: nothing kept yet, and one small thing to do in each realm. */
function first(say: Say): Day {
  const tabs = realms(say);
  const small = (realm: RealmId) => tabs[realm].map((t) => ({ ...t, why: [], next: say(`home.empty.${realm}`) }));
  return { sample: true, gentle: false, beats: OPEN, realms: { move: small("move"), food: small("food"), mind: small("mind"), health: small("health") }, now: "1:20", today: [], why: null };
}

export function sampleDay(say: Say, state: ScreenState): Day {
  if (state === "empty") return first(say);
  const day: Day = { sample: true, gentle: false, beats: ["done", "done", "rest", "done", "open", "open", "open"], realms: realms(say), now: "1:20", today: today(say), why: say("sample.today.why") };
  if (state === "offline") {
    const water: Entry = { id: "water", time: "1:05", what: say("home.offline.water"), realm: "food", done: true, unsent: true };
    return { ...day, today: [...day.today.slice(0, 3), water, ...day.today.slice(3)] };
  }
  if (state === "gentle") {
    const sit: Tab = { id: "gym", place: "gym", next: say("home.gentle.move"), why: [say("home.gentle.why.1"), say("home.gentle.why.2")], go: "start", href: "/move" };
    const easy = day.today.map((e) => (e.id === "arms" ? { ...e, what: say("home.gentle.sit") } : e.id === "wind_down" ? { ...e, id: "walk", time: "7:00", what: say("home.gentle.walk"), realm: "move" as const } : e));
    return { ...day, gentle: true, realms: { ...day.realms, move: [sit, { ...day.realms.move[1], why: [] }] }, today: easy, why: null };
  }
  return day;
}
