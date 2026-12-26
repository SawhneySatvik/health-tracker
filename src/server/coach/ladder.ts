import "server-only";
import type { BodyMoment } from "@taal/body";
import type { Card, Order, Style } from "@taal/cards";

export interface Step { order: Order; words: string; tried?: string }
/** Shortest first, then what helps most people: pictures and things outside the body. */
const STYLES: Style[] = ["action", "outside", "picture", "feel", "inside"];

/** What to do when someone is lost and no model can help: the card's own words, never the same way twice. */
export function ladder(card: Card, now: BodyMoment | null, tried: string[], mayChange: (id: string) => boolean): Step {
  const moment = card.moments.find((m) => m.id === now?.moment) ?? card.moments[0];
  const say = card.say[moment.id];
  const style = STYLES.find((s) => say[s] && !tried.includes(`${moment.id}:${s}`));
  if (style) return { order: { do: "explain", moment: moment.id, style }, words: say[style]!, tried: `${moment.id}:${style}` };
  if (!tried.includes(`${moment.id}:shown`)) return { order: { do: "show", moment: moment.id, view: card.views.depth ?? card.views.default, speed: "slow", loop: "moment" }, words: say.action!, tried: `${moment.id}:shown` };
  const easier = card.easier.find((e) => mayChange(e.to));
  if (easier) return { order: { do: "change", to: easier.to, why: easier.why }, words: easier.why };
  return { order: { do: "show", moment: card.moments[0].id, speed: "slow", loop: "whole" }, words: say.action! };
}
