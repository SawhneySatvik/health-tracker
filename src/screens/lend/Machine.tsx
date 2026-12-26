import type { Shown } from "@/coach/session";
import type { Say } from "../shell/words";
import css from "./lend.module.css";

/** Whose voice is heard, and that a machine made it. It stands there as long as the voice may be heard. One tap turns it off for this lesson. */
export function Machine({ home, say, onTap }: { home: NonNullable<Shown["home"]>; say: Say; onTap: () => void }) {
  // The coach has said the whole name. Beside the body there is room for a short one.
  const speaker = home.speaker.length > 14 ? home.speaker.split(/\s+/)[0] : home.speaker;
  return <span className={css.machine}>{say("lend.machine", { speaker })}<button type="button" aria-pressed={!home.on} onClick={onTap}>{say(home.on ? "lend.off.do" : "lend.on.do")}</button></span>;
}
