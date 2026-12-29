"use client";
import type { Card } from "@taal/cards";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCards, useFood, zoneHere } from "@/device/taal";
import { useField, type PlaceId } from "@/field";
import type { PlaceName } from "@/stage";
import { SWITCHES } from "@/switches";
import buddy from "../../../content/words/new/buddy.json";
import example from "../../../content/words/new/example.json";
import front from "../../../content/words/new/front.json";
import table from "../../../content/words/new/tour.json";
import { Button, ButtonLink, Header } from "../parts";
import { FIRST_LOOK } from "../setup/PersonStep";
import { orEnglish, type Taught } from "../shell/languages";
import { useMore } from "../shell/more";
import { changeTo, putUp, useClear, useStage } from "../shell/useStage";
import { useWords } from "../shell/words";
import { ashaOf } from "./asha";
import { Ask, Lighter, Say, Sees, Wrong } from "./Stops";
import { Plated } from "./Plated";
import { Beside } from "./Beside";
import css from "./tour.module.css";
import { END, goTo, STOPS, useStop, type Stop } from "./way";

export type Bodies = Record<"squat" | "seat" | "goblet", Card>;
/** Who is behind a stop, Asha or Kabir, what they do there, the empty place while they are still coming, and the picture for whoever has no live body. */
type Behind = { who?: "man"; does: keyof Bodies; in: PlaceName; empty: PlaceId; plain: PlaceId };
/** A stop without one: words on the grid, because the recording is the picture. The plate comes by itself. */
const BODY: Partial<Record<Stop | "end", Behind>> = {
  ask: { does: "squat", in: "gym", empty: "hall", plain: "turn" }, wrong: { does: "squat", in: "gym", empty: "hall", plain: "gym" }, say: { does: "seat", in: "lake", empty: "shore", plain: "bank" }, lighter: { does: "goblet", in: "gym", empty: "hall", plain: "gym" },
  buddy: { who: "man", does: "seat", in: "lake", empty: "shore", plain: "temple" }, end: { does: "squat", in: "lake", empty: "shore", plain: "shore" },
};
/** On a phone Kabir stands: in the low room above the words somebody who sits would lose their legs. */
const STANDS: Behind = { who: "man", does: "squat", in: "gym", empty: "hall", plain: "temple" };
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The room of a button that isn't there. */
const Gone = ({ children }: { children: string }) => <span className={css.gone} aria-hidden="true"><Button tabIndex={-1} disabled>{children}</Button></span>;

/** Seven stops through a made-up person's day. It asks for nothing, keeps nothing, and every stop can be left with Next, whatever is on it. */
export function TourPage({ bodies, answers }: { bodies: Bodies; answers: Record<Taught, string> }) {
  const { say, language } = useWords(), { say: more } = useMore(table), { say: said } = useMore(front), { say: bud } = useMore(buddy), l = orEnglish(language);
  const at = useStop(), stop: Stop | "end" = at < END ? STOPS[at] : "end", field = useField(), column = useRef<HTMLElement>(null), head = useRef<HTMLHeadingElement>(null);
  const cards = useCards(), food = useFood(), name = said("example.name"), tablet = more("tour.say.tablet"), [date] = useState(() => new Date());
  const asha = useMemo(() => (cards.length ? ashaOf({ name, tablet, date, zone: zoneHere(), cards, small: food.small }) : null), [name, tablet, date, cards, food]);

  // ---- the picture
  const [now, setNow] = useState<{ who: "woman" | "man"; does: keyof Bodies; where: PlaceName }>({ who: "woman", does: "squat", where: "gym" }), she = stop === "buddy" && field?.tall ? STANDS : BODY[stop], there = Boolean(she && now.does === she.does && now.where === she.in && now.who === (she.who ?? "woman"));
  const { stage, body } = useStage({ person: FIRST_LOOK[now.who], first: bodies.squat, place: "gym", own: { away: !there } }); useClear(stage, column);
  useEffect(() => {
    if (!field || stop === "plate") return; const s = stage.current;
    if (!she) return void field.go(null);
    if (body !== "ready" || !s) {
      if (body === "missing") return void field.go(she.plain);
      // whoever stands there from the page before goes at once, and the empty place comes as soon as it is here
      let on = true; void field.go(null).then(() => { if (on) void field.go(she.empty); }); return () => { on = false; };
    }
    if (there) return void changeTo(field, s);
    // somebody else, or another movement: the picture that is there now breaks up into it, and only then does the stop tell the body what to do
    void field.go("live", { turn: () => { putUp(field, s); s.become(bodies[she.does], she.in); setNow({ who: she.who ?? "woman", does: she.does, where: she.in }); } });
  }, [field, stop, body, stage, she, there, bodies]);
  useEffect(() => { if ((stop === "buddy" || stop === "end") && there && body === "ready" && still()) stage.current?.obey({ do: "hold" }); }, [stop, there, body, stage]);

  // ---- the way on
  const onward = useCallback((by: 1 | -1) => goTo(at + by), [at]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented || (e.target as HTMLElement).closest?.("input:not([type=checkbox]), textarea, select, [role=dialog]")) return;
      const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (by) { e.preventDefault(); onward(by); }
    };
    addEventListener("keydown", onKey); return () => removeEventListener("keydown", onKey);
  }, [onward]);
  // Whoever goes on with the keyboard stays on the same button. Where that button is gone, the new heading takes its place.
  const was = useRef(at);
  useEffect(() => { if (was.current === at) return; was.current = at; if (!document.activeElement || document.activeElement === document.body) head.current?.focus({ preventScroll: true }); }, [at]);

  const friend = said("example.friend"), title = (s: Stop | "end") => more(`tour.${s}.title`, { name: friend }), text = stop === "buddy" && SWITCHES.close ? more("tour.buddy.tick", { what: bud("show.sleep") }) : more(`tour.${stop}.text`), moves = { stage, ready: body === "ready" && there, still };
  return (
    <div className={css.page} data-stop={stop} data-flat={field?.kind === "flat" || undefined} lang={l === "od" ? "or" : undefined}>
      <main id="words" ref={column} className={css.column}>
        <Header className={css.header}><Link className={css.leave} href="/" prefetch={false}>{more("tour.leave")}</Link></Header>
        <div className={css.words}>
          <section key={stop} className={css.stop} aria-labelledby="stop">
            <h1 id="stop" ref={head} tabIndex={-1}>{title(stop)}</h1>
            <p className={css.text}>{text}</p>
            {stop === "ask" && <Ask {...moves} squat={bodies.squat} answer={answers[l]} />}
            {stop === "wrong" && <Wrong {...moves} />}
            {stop === "sees" && <Sees />}
            {stop === "say" && <Say {...moves} asha={asha} dishes={food.dishes} />}
            {stop === "lighter" && <Lighter {...moves} asha={asha} cards={cards} />}
            {stop === "plate" && <Plated asha={asha} names={food.dishes} column={column} />}
            {stop === "buddy" && <Beside asha={asha} />}
            {stop === "end" && <div className={css.do}><ButtonLink main href="/setup">{said("example.yours")}</ButtonLink><ButtonLink href="/example">{more("tour.end.look")}</ButtonLink></div>}
          </section>
          <p className="unseen" role="status">{at < END ? `${more("tour.at", { n: at + 1, all: END })}. ` : ""}{title(stop)} {text}</p>
          <div className={css.bar}>
            <nav aria-label={more("tour.stops")}><ol>{STOPS.map((s, i) => <li key={s}><button type="button" aria-label={`${i + 1}. ${title(s)}`} aria-current={i === at ? "step" : undefined} data-done={i < at || undefined} onClick={() => goTo(i)}><i /></button></li>)}</ol></nav>
            <small>{example["example.mark"][l]}</small>
            <div className={css.steps}>
              {/* each keeps its place on every stop, also where it isn't there: a second tap on Next never leads back */}
              {at > 0 ? <Button onClick={() => onward(-1)}>{say("setup.back")}</Button> : <Gone>{say("setup.back")}</Gone>}
              {at < END ? <Button main onClick={() => onward(1)}>{say("setup.next")}</Button> : <Gone>{say("setup.next")}</Gone>}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
