"use client";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useField } from "@/field";
import { SWITCHES } from "@/switches";
import front from "../../../content/words/new/front.json";
import tour from "../../../content/words/new/tour.json";
import { Button, ButtonLink, LightSwitch, Mark } from "../parts";
import { useAskedState, useMicrophone, useOnline, type ScreenState } from "../shell/state";
import { sayIn } from "../shell/more";
import { PlainLinks } from "../plain/Links";
import { PREVIEW } from "../shell/preview";
import { useWords, type WordKey } from "../shell/words";
import css from "./first.module.css";
import { Languages } from "./Languages";
import type { Line } from "./scene";
import { SCENES } from "./scenes";
import { APART, atRest, between, follow, settle, shown, wanted } from "./scrub";

const LAST = SCENES.length - 1;
const NOTES: Partial<Record<ScreenState, WordKey>> = { empty: "first.state.empty", loading: "first.state.loading", offline: "first.state.offline", error: "first.state.error", no_microphone: "first.state.no_microphone", gentle: "first.state.gentle" };
/** With these there is no picture, only words on the grid. */
const BARE: readonly ScreenState[] = ["empty", "loading", "error"];
const FORWARD = ["ArrowDown", "PageDown", " "], BACK = ["ArrowUp", "PageUp"];

function useFirstState(missing: boolean): ScreenState {
  const asked = useAskedState(), online = useOnline(), mic = useMicrophone();
  if (asked) return asked;
  if (!online) return "offline";
  if (missing) return "error";
  return mic === "none" ? "no_microphone" : "normal";
}

export function FirstPage() {
  const field = useField(), { say, language } = useWords(), read = (line: Line) => (typeof line === "string" ? say(line) : line(language));
  const [missing, setMissing] = useState(false), state = useFirstState(missing);
  const track = useRef<HTMLDivElement>(null), scenes = useRef<(HTMLElement | null)[]>([]);
  // Where the pixels are, kept outside React because it changes every frame. `resting` changes only when a scene settles.
  const at = useRef({ x: 0, pair: "", resting: 0, now: 0, top: 0, idle: 0 });
  const [resting, setResting] = useState(0), [now, setNow] = useState(0);
  const calm = state === "gentle", bare = BARE.includes(state);

  const where = useCallback(() => {
    const el = track.current;
    return el ? Math.min(LAST, Math.max(0, (scrollY / Math.max(1, el.offsetHeight - innerHeight)) * LAST)) : 0;
  }, []);
  const goTo = useCallback((scene: number) => {
    const el = track.current, still = calm || matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (el) scrollTo({ top: (Math.min(LAST, Math.max(0, scene)) / LAST) * (el.offsetHeight - innerHeight), behavior: still ? "instant" : "smooth" });
  }, [calm]);

  // the place: the scene you are at, or none
  useEffect(() => {
    if (!field) return;
    field.calm(calm);
    const scene = Math.round(where());
    at.current.x = scene;
    void field.go(bare ? null : SCENES[scene].place).then(() => { if (!bare) field.ready(SCENES.map((s) => s.place)); });
    return () => field.calm(false);
  }, [field, bare, calm, where]);

  useEffect(() => field?.onMissing(() => setMissing(true)), [field]);

  // the scroll moves the pixels
  useEffect(() => {
    if (!field) return;
    const here = at.current;
    here.pair = "";
    field.over(1);
    field.keep(() => { const scene = scenes.current[Math.round(here.x)]; return scene ? (field.tall ? scene.getBoundingClientRect().top - 6 : wordsEnd(scene) + 12) : 0; });
    const still = calm || matchMedia("(prefers-reduced-motion: reduce)").matches;
    const stop = field.follow((dt) => {
      here.idle = scrollY === here.top ? here.idle + dt : 0; here.top = scrollY;
      const to = wanted(where(), here.idle);
      here.x = here.idle < 0.35 || still ? follow(here.x, to, dt, still) : settle(here.x, to, dt);
      const { from, k } = between(here.x, SCENES.length), pair = `${from}`;
      field.hold(SCENES[from].place, SCENES[from + 1].place, k);
      if (k > 0 && k < 1 && here.pair !== pair) {
        here.pair = pair;
        field.words(titleOf(scenes.current[from]), titleOf(scenes.current[from + 1]));
      }
      scenes.current.forEach((el, i) => {
        if (!el) return;
        const s = shown(i, from, k, still ? undefined : here.x);
        el.style.setProperty("--title", s.title ? "1" : "0");
        el.style.setProperty("--words", s.words.toFixed(3));
        el.style.setProperty("--shift", `${s.shift.toFixed(1)}px`);
        el.dataset.here = String(s.words > 0.5);
      });
      const rest = atRest(from, k), near = k < 0.5 ? from : from + 1;
      if (rest !== here.resting) setResting((here.resting = rest));
      if (near !== here.now) setNow((here.now = near));
    });
    return () => { stop(); field.keep(null); field.words(null, null); };
  }, [field, calm, where, language]);

  // The keyboard moves a scene at a time. Nothing else ever moves the page: it stays where the hand left it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (e.altKey || e.ctrlKey || e.metaKey || (e.key === " " && target.closest("button, a"))) return;
      const step = FORWARD.includes(e.key) ? (e.shiftKey ? -1 : 1) : BACK.includes(e.key) ? -1 : 0;
      const to = step ? Math.round(where()) + step : e.key === "Home" ? 0 : e.key === "End" ? LAST : null;
      if (to === null || to < 0 || to > LAST) return;
      e.preventDefault();
      goTo(to);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [goTo, where]);

  const note = NOTES[state], tryLabel = say(state === "no_microphone" ? "first.try.typing" : "first.try");
  const tryIt = state === "offline" ? <Button main disabled>{tryLabel}</Button> : <ButtonLink main href="/try">{tryLabel}</ButtonLink>;

  const example = SWITCHES.front && !PREVIEW ? (SWITCHES.tour ? <ButtonLink href="/demo">{sayIn(tour, language)("tour.try")}</ButtonLink> : <ButtonLink href="/example">{sayIn(front, language)("front.example")}</ButtonLink>) : null;

  return (
    <div ref={track} data-first="" style={{ "--apart": APART } as CSSProperties}>
      {SCENES.map((s) => <i key={s.id} className={css.stop} aria-hidden="true" />)}
      <div className={css.stage}>
        <header className={css.header}>
          <Mark />
          <LightSwitch />
          <span className={css.top} data-in={(now > 0 && now < LAST) || undefined}>{state !== "offline" && <ButtonLink main small href="/try">{tryLabel}</ButtonLink>}</span>
          <ButtonLink small href={PREVIEW ? "/move" : "/account"} className={css.signin}>{say(PREVIEW ? "move.all" : "first.sign_in")}</ButtonLink>
        </header>
        <main id="words">
          {SCENES.map(({ id, title, text, Demo }, i) => {
            const Title = i ? "h2" : "h1";
            return (
              <article key={id} id={id} className={css.scene} data-note={(i === 0 && !!note) || undefined} ref={(el) => { scenes.current[i] = el; }} onFocus={() => { if (Math.round(where()) !== i) goTo(i); }}>
                <Title className={css.title}>{read(title)}</Title>
                <p className={css.text}>{read(text)}</p>
                {Demo && <Demo on={resting === i} />}
                {i === 0 && note && (
                  <p className={css.note} role="status" data-state={state}><i aria-hidden="true" />
                    <span>{say(note)}{state === "error" && <button type="button" onClick={() => location.reload()}>{say("state.try_again")}</button>}</span>
                  </p>
                )}
                {i === 0 && <div className={css.actions}>{tryIt}{example ?? <Button onClick={() => goTo(1)}>{say("first.watch")}</Button>}</div>}
                {i === 0 && <Languages />}
                {i === LAST && <><div className={css.actions}>{tryIt}{example}{PREVIEW && <ButtonLink href="/move">{say("preview.moves")}</ButtonLink>}</div><small className={css.small}>{say(PREVIEW ? "preview.small" : "first.rhythm.small")} {PREVIEW && <><Link href="/film" prefetch={false}>{say("preview.film.link")}</Link> </>}</small><nav className={css.foot}><PlainLinks /><Link href="/credits" prefetch={false}>{say("credits.link")}</Link></nav></>}
              </article>
            );
          })}
        </main>
        <nav className={css.dots} aria-label={say("first.scenes")}>
          {SCENES.map((s, i) => <button key={s.id} type="button" aria-label={read(s.title)} aria-current={i === now || undefined} onClick={() => goTo(i)}><i /></button>)}
        </nav>
      </div>
    </div>
  );
}

/** The right edge of what is really written, which is often short of the column. */
const wordsEnd = (scene: HTMLElement) => Math.max(...[...scene.children].map((el) => el.getBoundingClientRect().right));

const titleOf = (scene: HTMLElement | null) => scene?.querySelector<HTMLElement>("h1, h2") ?? null;
