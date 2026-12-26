"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { keepPlate, look, portion, STEPS, type Item, type Seen, type Slot } from "@/device/photo";
import { openTaal, useFood, useTaal } from "@/device/taal";
import { useField } from "@/field";
import { amount } from "../home/real";
import { Button, ButtonLink, LightSwitch, Mark } from "../parts";
import { useClear } from "../shell/useStage";
import { useOnline } from "../shell/state";
import { Unopened } from "../shell/Unopened";
import { useWords } from "../shell/words";
import css from "./plate.module.css";

type Step = { is: "ask" } | { is: "looking" } | { is: "guess"; items: Item[]; slot: Slot; others: number } | { is: "kept"; id: string; items: Item[] } | { is: Exclude<Seen["is"], "seen"> };

/** A photo of the plate, read once and thrown away. Nothing is written down until the person says it is right. */
export function PlatePage() {
  const { say } = useWords(), field = useField(), online = useOnline(), taal = useTaal(), food = useFood(), begun = Boolean(taal.profile?.ready_at), column = useRef<HTMLElement>(null), title = useRef<HTMLHeadingElement>(null);
  const [step, setStep] = useState<Step>({ is: "ask" }), [many, setMany] = useState<number[]>([]), [picture, setPicture] = useState<string | null>(null), [saving, setSaving] = useState(false);
  const asked = useRef<AbortController | null>(null), was = useRef(step.is);
  useClear(useRef(null), column);
  useLayoutEffect(() => { if (field) void field.go("thali"); }, [field]);
  useEffect(() => () => asked.current?.abort(), []);
  useEffect(() => () => { if (picture) URL.revokeObjectURL(picture); }, [picture]);
  useEffect(() => { if (was.current !== step.is) { was.current = step.is; title.current?.focus({ preventScroll: true }); scrollTo({ top: 0 }); } }, [step.is]);

  const take = async (file: File | undefined) => {
    if (!file) return;
    asked.current?.abort(); const mine = new AbortController(); asked.current = mine;
    setPicture(URL.createObjectURL(file)); setStep({ is: "looking" });
    const seen = await look(file, mine.signal); if (mine.signal.aborted) return;
    if (seen.is === "seen" && seen.items.length) { setMany(seen.items.map(() => 1)); setStep({ ...seen, is: "guess" }); }
    else { setPicture(null); setStep({ is: seen.is === "seen" ? "unread" : seen.is }); }
  };
  const change = (n: number, by: 1 | -1) => setMany(many.map((m, i) => (i === n ? STEPS[Math.max(0, Math.min(STEPS.length - 1, STEPS.indexOf(m as (typeof STEPS)[number]) + by))] : m)));
  const keep = async () => {
    if (step.is !== "guess" || saving) return;
    setSaving(true);
    const items = step.items.map((i, n) => portion(i, many[n])).filter((_, n) => many[n] > 0);
    try { const id = await keepPlate(await openTaal(), step.slot, items); setPicture(null); setStep({ is: "kept", id, items }); } catch { setPicture(null); setStep({ is: "lost" }); } finally { setSaving(false); }
  };
  const undo = async (id: string) => { await (await openTaal()).remove(id); setStep({ is: "ask" }); };

  const dish = (i: Item) => food.dishes[i.dish] ?? i.dish.replaceAll("_", " "), upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  // On a phone the first opens the camera. On a laptop both open the files, so there is only one.
  const choose = (camera: boolean, first: boolean) => (
    <label className={css.choose} data-main={first || undefined} data-camera={camera || undefined}>
      <input type="file" accept="image/*" {...(camera && { capture: "environment" as const })} onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ""; }} />{say(camera ? "plate.take" : "plate.pick")}
    </label>
  );
  const both = <div className={css.do}>{choose(true, true)}{choose(false, false)}</div>;

  return (
    <div className={css.page}>
      <main id="words" ref={column} className={css.column}>
        <header className={css.header}><Mark href="/home" /><LightSwitch /></header>
        <section key={step.is} className={css.all}>
          {taal.ready && !begun ? <><h1>{say("move.setup")}</h1><p>{say("move.setup.text")}</p><div className={css.do}><ButtonLink main href="/setup">{say("home.setup")}</ButtonLink></div></>
            : taal.failed === "store" ? <Unopened failed="store" scene={false} />
            : step.is === "ask" && !online ? <><h1 ref={title} tabIndex={-1}>{say("plate.title")}</h1><p role="status">{say("plate.offline")}</p><div className={css.do}><ButtonLink main href="/home">{say("plate.tell")}</ButtonLink></div></>
            : step.is === "ask" ? <><h1 ref={title} tabIndex={-1}>{say("plate.title")}</h1><p>{say("plate.text")}</p>{both}<p className={css.note}>{say("plate.note")}</p></>
            : step.is === "looking" ? <><h1 ref={title} tabIndex={-1} role="status">{say("plate.looking")}</h1>{picture && <Shot src={picture} busy />}</>
            : step.is === "guess" ? <>
                <h1 ref={title} tabIndex={-1}>{say("plate.guess")}</h1><p>{say("plate.guess.text")}</p>{picture && <Shot src={picture} />}
                <ul className={css.guess}>{step.items.map((i, n) => (
                  <li key={i.dish} data-off={!many[n] || undefined}>
                    <p><b>{upper(dish(i))}</b><span aria-live="polite">{many[n] ? amount(portion(i, many[n]).how_much, say) : say("plate.off")}</span></p>
                    <button type="button" aria-label={say("plate.less", { dish: dish(i) })} disabled={!many[n]} onClick={() => change(n, -1)}><i aria-hidden="true" /></button>
                    <button type="button" aria-label={say("plate.more", { dish: dish(i) })} disabled={many[n] === STEPS.at(-1)} onClick={() => change(n, 1)}><i aria-hidden="true" data-more="" /></button>
                  </li>))}</ul>
                {step.others > 0 && <p>{say("plate.others")}</p>}
                <div className={css.do}><Button main disabled={saving || !many.some(Boolean)} onClick={() => void keep()}>{say("plate.yes")}</Button><Button onClick={() => { setPicture(null); setStep({ is: "ask" }); }}>{say("plate.again")}</Button></div>
              </>
            : step.is === "kept" ? <><h1 ref={title} tabIndex={-1} role="status">{say("plate.kept")}</h1><p className={css.what}>{upper(step.items.map((i) => `${amount(i.how_much, say)} ${dish(i)}`).join(", "))}</p><div className={css.do}><ButtonLink main href="/home">{say("plate.home")}</ButtonLink><Button onClick={() => void undo(step.id)}>{say("plate.undo")}</Button></div></>
            : <><h1 ref={title} tabIndex={-1}>{say("plate.title")}</h1><p role="alert">{say(`plate.${step.is}`)}</p>{step.is === "unread" || step.is === "lost" ? both : null}<div className={css.do}><ButtonLink href="/home">{say("plate.tell")}</ButtonLink></div></>}
        </section>
      </main>
    </div>
  );
}
/** The person's own photo, on this device only. */
// eslint-disable-next-line @next/next/no-img-element
const Shot = ({ src, busy }: { src: string; busy?: boolean }) => <div className={css.shot} data-busy={busy || undefined}><img src={src} alt="" /></div>;
