import type { Say } from "../shell/words";
import { bodyName } from "../week/words";

const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);
/** "Left knee". A part with no side is only its name. */
export const spotName = ({ part, side }: { part: string; side?: string }, say: Say) => {
  const name = bodyName(part, say);
  return side === "left" || side === "right" || side === "both" ? capital(say(`pain.named.${side}`, { part: side === "both" ? name : name.toLowerCase() })) : name;
};
