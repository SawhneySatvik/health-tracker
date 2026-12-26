import type { Shown } from "@/coach/session";
import { shownNow } from "../shell/languages";
import type { Say } from "../shell/words";

/** What just changed on the body, in a few words. */
export function didOf(s: Shown, say: Say): string {
  if (s.note && !s.did) return say(s.note === "noisy" ? "try.noisy" : "try.resting");
  if (!s.did) return "";
  if ("command" in s.did) {
    const c = s.did.command;
    return c === "slower" || c === "faster" ? say(`try.did.${c}`) : c === "from_the_side" ? say("try.did.side") : c === "from_the_front" ? say("try.did.front") : c === "stop" || c === "wait" ? say("try.did.held") : "";
  }
  const o = s.did.order;
  switch (o.do) {
    case "show": return say(`try.did.${o.view ?? s.card.views.default}`);
    case "show_mistake": return say("try.did.mistake");
    case "pace": return say(`try.did.${o.to}`);
    case "nudge": return say(`try.did.${o.what}`);
    case "change": return say("try.did.change", { name: s.card.names[shownNow()] ?? s.card.names.en });
    case "hold": case "ask": return say("try.did.held");
    default: return "";
  }
}
