"use client";
import type { Card } from "@taal/cards";
import { useCallback, useState } from "react";
import type { Room, Step } from "@/buddy/shapes";
import { quietHere, useQuiet } from "@/device/hold";
import { askServer } from "../buddy/ask";
import { Nudges } from "../buddy/Nudges";
import { useWith } from "../buddy/useWith";
import { useWords } from "../shell/words";
import { Session } from "./Session";
import { None } from "./None";

/**
 * For the friend who has only a link. They have answered no health questions, so the warning signs come first, and then only gentle movements.
 * After a danger sign this browser is quiet until that is over. Until when is all that it keeps, and where they have a Taal of their own on it, that hears of the sign too.
 */
export function LinkSide({ cards }: { cards: Record<string, Card> }) {
  const { say: word, language } = useWords(), quiet = useQuiet(), { link, token, nudge } = useWith(language), key = token() ?? "", [first, setFirst] = useState(link.on);
  // Once they have met here, the three minutes go on even when the other one ends it all in the middle.
  if (link.on && !first) setFirst(link.on);
  const on = link.on ?? first, ask = useCallback((step: Step) => askServer<Room>("/api/together/with", { do: step, token: key }), [key]);
  if (!on) return <None at={link.at === "wait" ? "wait" : link.at === "away" || link.at === "often" ? "away" : "none"} home="/with" />;
  return <Session cards={cards} name={on.them.name} ask={ask} home="/with" may="ask" bar={quiet ? word("try.rest.text") : undefined} resting={quiet} lowersSugar={false /* nobody has asked them */}
    onDanger={(sign) => { quietHere(); void import("@/device/danger").then((d) => d.markIfHere(sign)).catch(() => { /* the quiet above holds */ }); }}
    after={<Nudges name={on.them.name} them={on.them} came={[]} can={on.can} left={on.left} onSend={async (n) => !(await nudge(n))} />} />;
}
