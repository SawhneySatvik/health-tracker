import type { Card } from "@taal/cards";
import plans from "../../content/sight/plan.json" with { type: "json" };
import { lineOf, type Taught } from "./lines.ts";

/** These have a line of their own. The jumping jack's card also says to keep the arms low, and those the camera can't count. */
const OWN = ["chest", "lower", "arms_half"] as const, own = (cue: string): cue is (typeof OWN)[number] => (OWN as readonly string[]).includes(cue);
/** What is said for the one thing the camera noticed. Beside our own lines it is how the card puts that mistake right. The card comes in the person's language. */
export const tipFor = (card: Pick<Card, "mistakes">, cue: string, l: Taught): string | null => (own(cue) ? lineOf(`see_${cue}`, l) : (card.mistakes.find((m) => m.id === cue)?.fix ?? null));
/** The one the camera looks for in a movement, if it looks for any. The squat's are lines like all the others. */
export function tipsOf(card: Pick<Card, "id" | "mistakes">, l: Taught): string[] {
  const looks = (plans as Record<string, { fault?: { id: string } }>)[card.id]?.fault, tip = looks ? tipFor(card, looks.id, l) : null; return tip ? [tip] : [];
}
