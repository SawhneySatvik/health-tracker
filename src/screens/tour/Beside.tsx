"use client";
import { useMemo, useState } from "react";
import { closerOf } from "@/buddy/closer";
import { shownOf } from "@/device/buddy";
import { SWITCHES } from "@/switches";
import buddy from "../../../content/words/new/buddy.json";
import front from "../../../content/words/new/front.json";
import { Flip } from "../buddy/Flip";
import { neverSees } from "../buddy/never";
import { Seen } from "../buddy/Seen";
import { Theirs } from "../buddy/Theirs";
import { previewOf } from "../buddy/willSee";
import { useMore } from "../shell/more";
import type { Asha } from "./asha";
import { Wait } from "./Stops";
import css from "./tour.module.css";

/** His side, drawn by the very lines that draw it for a real buddy. With `close` on she can tick one thing more, and only then does it stand there. */
export function Beside({ asha }: { asha: Asha | null }) {
  const { say, language } = useMore(buddy), { say: said } = useMore(front), [sleep, setSleep] = useState(false), h = asha?.evening;
  const shown = useMemo(() => {
    if (!h || !asha) return null; const { sleep: hours } = closerOf(sleep ? ["sleep"] : [], { entries: h.entries, medicines: h.profile.medicines, dish: () => false, now: h.now, zone: h.zone, on: false });
    return previewOf({ name: said("example.name"), day: asha.today, told: shownOf(h.entries, asha.plan, h.now, h.zone), shows: ["week"], move: (id) => id, ...(hours !== undefined && { closer: { sleep: hours } }) });
  }, [h, asha, said, sleep]);
  if (!shown) return <div className={css.demo}><Wait /></div>;
  return (
    <div className={`${css.demo} ${css.beside}`}>
      {SWITCHES.close && <ul className={css.tick} data-lit=""><Flip on={sleep} name={say("show.sleep")} text={say("show.sleep.text")} onFlip={setSleep} /></ul>}
      <Theirs title={say("buddy.sees", { name: said("example.friend") })} never={neverSees("show", sleep ? ["week", "sleep"] : ["week"], language)}><Seen shown={shown} /></Theirs>
    </div>
  );
}
