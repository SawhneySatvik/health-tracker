"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Why } from "@/buddy/shapes";
import { useAccount } from "@/device/account";
import { ringHeld, spareRing } from "@/device/buddy";
import { ringLook, ringOff, ringOn } from "@/device/ring";
import { useTaal } from "@/device/taal";
import { useField } from "@/field";
import type { RingStanding } from "@/ring/shapes";
import notify from "../../../content/words/new/notify.json";
import table from "../../../content/words/new/ring.json";
import { Button, ButtonLink, Header } from "../parts";
import form from "../setup/setup.module.css";
import { useMore } from "../shell/more";
import { useClear } from "../shell/useStage";
import { Phone } from "./Phone";
import css from "./ring.module.css";

/** A reminder by telephone: what it is, a yes of its own, and one tap that ends it. Until there is a real line, it can only be tried on this page. */
export function RingPage() {
  const { say } = useMore(table), { say: near } = useMore(notify), { store } = useTaal(), { owner } = useAccount(), field = useField(), column = useRef<HTMLElement>(null);
  const [standing, setStanding] = useState<RingStanding | Why | null>(null), [at, setAt] = useState("18:00"), [busy, setBusy] = useState(false), [note, setNote] = useState<"stopped" | "failed" | "night" | null>(null);
  useLayoutEffect(() => { if (field) void field.go("lake"); }, [field]);
  useClear(useRef(null), column);
  // The mark may come from their other device while this page is open.
  const held = store !== null && ringHeld(store), signed = Boolean(owner || (store && !store.person().local));
  useEffect(() => { if (!store || !signed) return; let here = true; void ringLook().then((s) => { if (here) setStanding(s); }); return () => { here = false; }; }, [store, signed]);

  const change = async (run: () => Promise<RingStanding | Why>, good: "stopped" | null) => {
    if (busy) return; setBusy(true); setNote(null); const s = await run(); setBusy(false);
    if (typeof s === "string") return setNote(s === "night" ? "night" : "failed");
    setStanding(s); setNote(good); if (s.on && store) void spareRing(store);
  };
  const now = !signed ? "out" : standing, open = now !== null && typeof now !== "string" ? now : null;
  return (
    <div className={css.page}>
      <main id="words" ref={column} className={css.column}>
        <Header className={css.header} to="/home" back="/you" />
        <div className={css.all}>
          <section>
            <h1>{say("ring.title")}</h1><p>{say("ring.text")}</p><p>{say("ring.rules")}</p>
            {open?.on ? <><p className={css.on}>{say("ring.on", { time: open.on.at })}</p><div className={css.do}><Button main disabled={busy} onClick={() => void change(ringOff, "stopped")}>{say("ring.say.stop")}</Button></div></>
              : now === null ? <p aria-busy="true" /> : now === "out" ? <><p>{near("notify.out")}</p><div className={css.do}><ButtonLink small href="/account">{near("near.row.go")}</ButtonLink></div></>
              : now === "closed" || (open && !open.open) ? <p>{say("ring.closed")}</p> : !open ? <p>{near("notify.away")}</p> : held ? <p>{say("ring.held")}</p>
              : <form className={css.when} onSubmit={(e) => { e.preventDefault(); void change(() => ringOn(at), null); }}>
                  <label className={form.field}><span>{near("notify.time")}</span><input type="time" required value={at} onChange={(e) => setAt(e.target.value)} /></label>
                  <Button main disabled={busy || !at} type="submit">{say("ring.yes")}</Button>
                </form>}
            <p className={css.note} role="status">{note === "stopped" ? say("ring.stopped") : note === "night" ? near("notify.night") : note === "failed" ? near("notify.failed") : ""}</p>
          </section>
          <Phone />
        </div>
      </main>
    </div>
  );
}
