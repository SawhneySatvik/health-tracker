"use client";
import { dayOf } from "@taal/store";
import { named } from "@/buddy/closer";
import { isClose, type Close } from "@/buddy/lists";
import type { Show, Shown } from "@/buddy/shapes";
import { closerHere, shownOf } from "@/device/buddy";
import { arrived, useCards, useFood, useMinute, useTaal, zoneHere } from "@/device/taal";
import table from "../../../content/words/new/buddy.json";
import { cardName } from "../shell/cardName";
import { useMore } from "../shell/more";
import { useWords } from "../shell/words";
import { previewOf } from "./willSee";
import { Seen } from "./Seen";

/** What the last movement and the others are called here. */
function useMove() { const cards = useCards(), { language } = useWords(); return { cards, move: (id: string) => { const card = cards.find((c) => c.id === id); return card ? cardName(card, language) : null; } }; }
/** What would leave this device now for these ticks, named by the lines our server names it with. Null until our movements and dishes are here, because without them it could say something else than what will be seen. */
export function useCloser(shows: readonly Show[]): Pick<Shown, Close> | null {
  const { entries, profile } = useTaal(), { cards, move } = useMove(), { dishes } = useFood(), { say } = useMore(table), has = (id: string) => Object.hasOwn(dishes, id); useMinute();
  if (!shows.some(isClose)) return {};
  if (!profile || !arrived(cards) || (shows.includes("meals") && !Object.keys(dishes).length)) return null;
  return named(closerHere(shows, profile, entries, has), { move, act: (id) => say(`act.${id}`), dish: (id) => (has(id) ? dishes[id] : null), other: say("seen.other") });
}

/** This person as a buddy would see them now, from their own days. Never an example. */
export function Preview({ name, shows = [] }: { name: string; shows?: readonly Show[] }) {
  const { entries, plan } = useTaal(), { move } = useMove(), closer = useCloser(shows), now = useMinute(), zone = zoneHere();
  return <Seen shown={previewOf({ name, day: dayOf(now, zone), told: shownOf(entries, plan, now, zone), shows, move: (id) => move(id) ?? id.replaceAll("_", " "), closer: closer ?? {} })} />;
}
