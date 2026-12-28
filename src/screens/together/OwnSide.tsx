"use client";
import type { Card } from "@taal/cards";
import { allowed, beforeWorkout, type Sign } from "@taal/rules";
import { useState } from "react";
import type { Pair, Room, Step } from "@/buddy/shapes";
import { hushed, nudgeBuddy, useBuddy } from "@/device/buddy";
import { markDanger } from "@/device/danger";
import { useExample } from "@/device/example";
import { forLesson, personOf } from "@/device/person";
import { heldBy, openTaal, useCards, useMinute, useTaal } from "@/device/taal";
import table from "../../../content/words/new/buddy.json";
import { askServer } from "../buddy/ask";
import { Nudges } from "../buddy/Nudges";
import { useMore } from "../shell/more";
import { useWords } from "../shell/words";
import { reasons } from "../week/words";
import { None } from "./None";
import { Session } from "./Session";

const ask = (step: Step) => askServer<Room>("/api/together", { do: step });
/** For somebody with their own Taal. Their own rules decide about each movement, as everywhere. Who hasn't answered the health questions is asked for the warning signs, like the friend with a link. */
export function OwnSide({ cards }: { cards: Record<string, Card> }) {
  const { say } = useMore(table), { say: word } = useWords(), taal = useTaal(), all = useCards(), now = useMinute(), example = useExample(), { standing, why } = useBuddy(true), here = standing?.in && standing.pair?.state === "on" ? standing.pair : null, [first, setFirst] = useState<Pair | null>(null);
  // Once they have met here, the three minutes go on even when the other one ends it all in the middle.
  if (here && !first) setFirst(here);
  const pair = here ?? first;
  const held = heldBy(taal, all, now), known = !example && Boolean(taal.profile?.ready_at), who = held && known ? personOf(held) : null;
  const may = (card: Card) => (who ? allowed(card, who).ok : false);
  const done = async (card: Card, reps: number, seconds: number) => {
    if (example || reps < 1) return;
    const store = await openTaal();
    await store.add(card.group === "breath" ? { kind: "breath", data: { which: card.id, minutes: Math.round(seconds / 6) / 10 }, source: "coach", sure: "said" } : { kind: "set", data: { move: card.id, card_version: card.version, reps }, source: "coach", sure: "said" });
  };
  if (!pair) return <None at={!standing && !why ? "wait" : !standing ? "away" : "none"} home="/buddy" />;
  if (!taal.ready || (known && !who)) return <None at="wait" home="/buddy" />;
  const name = pair.other ?? say("buddy.someone"), breath = cards.belly_breath && who ? allowed(cards.belly_breath, who) : null,
    // Whoever isn't set up has no rules of their own yet, but the quiet after a danger sign holds for them as well.
    resting = !known && !example && hushed(taal.profile, now), bar = breath && !breath.ok ? reasons([breath.rule], word)[0] ?? "" : resting ? word("try.rest.text") : undefined;
  return <Session cards={cards} name={name} ask={ask} home="/buddy" may={known ? may : "ask"} bar={bar} resting={resting} before={who && held ? beforeWorkout(who.medicines, who.facts.last_meal, held.now) : []} look={taal.profile?.look ?? undefined} lowersSugar={held ? forLesson(held).lowersSugar : false} onDone={done} onDanger={(sign: Sign) => void markDanger(sign)}
    after={<Nudges name={name} them={pair.them} came={[]} can={pair.can} left={pair.left} onSend={async (n) => !(await nudgeBuddy(n))} />} />;
}
