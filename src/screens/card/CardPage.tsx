"use client";
import { dayOf } from "@taal/store";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { hushed, useBuddy } from "@/device/buddy";
import { useExample } from "@/device/example";
import { useMinute, useTaal, zoneHere } from "@/device/taal";
import { useField } from "@/field";
import { PLACES, still } from "@/field/places";
import table from "../../../content/words/new/card.json";
import mark from "../../../content/words/new/example.json";
import welcome from "../../../content/words/new/welcome.json";
import { Button, ButtonLink, Header } from "../parts";
import { dateName } from "../shell/languages";
import { useLight } from "../shell/light";
import { useMore } from "../shell/more";
import { useClear } from "../shell/useStage";
import { useWords } from "../shell/words";
import { Unopened } from "../shell/Unopened";
import { SWITCHES } from "@/switches";
import { drawCard, HIGH, WIDE } from "./draw";
import { numbersOf, placeOf } from "./week";
import css from "./card.module.css";

/** The last seven days as one picture, made here. Only the person's own tap sends it anywhere. */
export function CardPage() {
  const { say, language } = useMore(table), { say: word } = useWords(), { say: easy } = useMore(welcome), { say: named } = useMore(mark), light = useLight(), field = useField(), taal = useTaal(), now = useMinute(), example = useExample(), { standing } = useBuddy();
  const zone = zoneHere(), today = dayOf(now, zone), pair = standing?.in ? standing.pair : null, came = pair && !hushed(taal.profile, now) ? pair.nudges : [];
  const { days, cheers, from, to } = numbersOf(taal.entries, taal.plan, came, now, zone, today), [turned, setTurned] = useState(0), [shown, setShown] = useState(true), place = placeOf(today, turned);
  const column = useRef<HTMLElement>(null), canvas = useRef<HTMLCanvasElement>(null), [ready, setReady] = useState<string | null>(null), [failed, setFailed] = useState(false);
  useLayoutEffect(() => { if (field) void field.go(place); }, [field, place]);
  useClear(useRef(null), column);

  const when = useMemo(() => new Intl.DateTimeFormat(dateName(language), { day: "numeric", month: "short", timeZone: "UTC" }).formatRange(new Date(`${from}T12:00:00Z`), new Date(`${to}T12:00:00Z`)), [language, from, to]);
  const label = say(days === 1 ? "card.one" : "card.many"), cheered = shown && cheers > 0 ? (cheers === 1 ? say("card.cheers.one") : say("card.cheers", { n: cheers })) : null, name = example ? named("example.mark") : word("app.name"), said = [place, light, days, label, cheered, when, name].join("|");
  useEffect(() => {
    if (!taal.ready || !days) return;
    let on = true;
    void (async () => {
      const picture = new Image(); picture.src = still(place, light); await picture.decode();
      const font = getComputedStyle(document.body).fontFamily, all = [label, cheered ?? "", when, name, String(days)].join(" ");
      // the letters of this language may not have been needed at this weight yet
      await Promise.all([400, 500].map((w) => document.fonts.load(`${w} 80px ${font}`, all)));
      const c = canvas.current?.getContext("2d"); if (!on || !c) return;
      drawCard(c, picture, PLACES[place].focus, { days, label, cheers: cheered, when, name, font, tall: Number(getComputedStyle(document.documentElement).getPropertyValue("--tall")) > 0, colours: PAGE[light] });
      setReady(said);
    })().catch(() => { if (on) setFailed(true); });
    return () => { on = false; };
  }, [taal.ready, days, place, light, label, cheered, when, name, said]);

  const file = () => new Promise<File | null>((ok) => canvas.current!.toBlob((b) => ok(b && new File([b], `taal-${to}.png`, { type: "image/png" })), "image/png"));
  const save = async () => { const f = await file(); if (!f) return setFailed(true); const url = URL.createObjectURL(f), a = document.createElement("a"); a.href = url; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000); };
  const share = async () => {
    setFailed(false); const f = await file(); if (!f) return setFailed(true);
    try { await navigator.share({ files: [f] }); } catch (e) { if ((e as Error).name !== "AbortError") setFailed(true); }
  };
  // Many laptops have a share button for links only.
  const can = typeof navigator !== "undefined" && "canShare" in navigator && navigator.canShare({ files: [new File([""], "taal.png", { type: "image/png" })] }), made = ready === said;
  return (
    <div className={css.page}>
      <main id="words" ref={column} className={css.column}>
        <Header className={css.header} to="/home" back="/progress" />
        {!taal.ready ? <section className={css.all}><Unopened failed={taal.failed} /></section> : !days ? (
          <section className={css.all}><h1>{say("card.none")}</h1><p>{say("card.none.text")}</p><div className={css.do}>{SWITCHES.welcome ? <ButtonLink main href="/move/now?easy">{easy("back.title")}</ButtonLink> : <ButtonLink main href="/move">{word("move.all")}</ButtonLink>}</div></section>
        ) : (
          <section className={css.all}>
            <div className={css.words}><h1>{say("card.title")}</h1><p>{say("card.text")}</p></div>
            <canvas ref={canvas} className={css.card} width={WIDE} height={HIGH} data-made={made || undefined} role="img" aria-label={[`${days} ${label}`, cheered, when].filter(Boolean).join(". ")} />
            <div className={css.tools}>
              <div className={css.do}>{can && <Button main disabled={!made} onClick={() => void share()}>{say("card.share")}</Button>}<Button main={!can} disabled={!made} onClick={() => void save()}>{say("card.save")}</Button></div>
              <div className={css.small}><button type="button" onClick={() => setTurned(turned + 1)}>{say("card.other")}</button>{cheers > 0 && <button type="button" role="switch" aria-checked={shown} onClick={() => setShown(!shown)}><i aria-hidden="true" />{say("card.with")}</button>}</div>
              <p className={css.note} role="status">{failed && say("card.failed")}</p>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
/** The same colours as in globals.css, whole: there they fade when the light changes, and a picture can't be half way. */
const PAGE = { night: { page: "#090b0e", ink: "#eceee9", soft: "#969da3", lit: "#e6b68b" }, day: { page: "#edf0ee", ink: "#14181b", soft: "#566068", lit: "#a8512a" } } as const;
