"use client";
import { dayOf } from "@taal/store";
import type { Show } from "@/buddy/shapes";
import { shownOf } from "@/device/buddy";
import { useCards, useMinute, useTaal, zoneHere } from "@/device/taal";
import { cardName } from "../shell/cardName";
import { useWords } from "../shell/words";
import { previewOf } from "./willSee";
import { Seen } from "./Seen";

/** This person as a buddy would see them now, from their own days. Never an example. */
export function Preview({ name, shows = [] }: { name: string; shows?: readonly Show[] }) {
  const { entries, plan } = useTaal(), cards = useCards(), now = useMinute(), zone = zoneHere(), { language } = useWords();
  const move = (id: string) => { const card = cards.find((c) => c.id === id); return card ? cardName(card, language) : id.replaceAll("_", " "); };
  return <Seen shown={previewOf({ name, day: dayOf(now, zone), told: shownOf(entries, plan, now, zone), shows, move })} />;
}
