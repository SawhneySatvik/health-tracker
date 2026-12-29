"use client";
// The first page as one story in seven scenes. The words are here at once, over a still. The live body comes when the page is already in use, and only on a device that can carry it.
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import type { Card } from "@taal/cards";
import type { PlaceName } from "@/stage";
import { useField, type PlaceId } from "@/field";
import front from "../../../../content/words/new/front.json";
import story from "../../../../content/words/new/story.json";
import tour from "../../../../content/words/new/tour.json";
import { SWITCHES } from "@/switches";
import { Button, ButtonLink, Help, LightSwitch, Mark } from "../../parts";
import { useHere } from "../../home/here";
import { PlainLinks } from "../../plain/Links";
import { useLight } from "../../shell/light";
import { sayIn } from "../../shell/more";
import { useAskedState, useMicrophone, useOnline, type ScreenState } from "../../shell/state";
import { useWords, type WordKey } from "../../shell/words";
import first from "../first.module.css";
import { Languages } from "../Languages";
import type { Line } from "../scene";
import { APART, atRest, between, follow, settle, shown, wanted } from "../scrub";
import type { Acts, Body } from "./body";
import { breatheOn, reach, screens, startOf, STAY, type Path } from "./path";
import { Behind, MIND, STORY, type CardName } from "./scenes";
import css from "./story.module.css";
import { Touch } from "./Touch";

export type StoryCards = Record<CardName, Card | null>;
const LAST = STORY.length - 1, NONE: ReadonlySet<PlaceId> = new Set();
const NOTES: Partial<Record<ScreenState, WordKey>> = { empty: "first.state.empty", loading: "first.state.loading", offline: "first.state.offline", error: "first.state.error", no_microphone: "first.state.no_microphone", gentle: "first.state.gentle" };
/** With these there is no picture, only words on the grid. */
const BARE: readonly ScreenState[] = ["empty", "loading", "error"];
/** Where the live body will stand, with nobody there yet. */
const emptyOf = (place: PlaceName): PlaceId => (place === "gym" ? "hall" : "shore");
const FORWARD = ["ArrowDown", "PageDown", " "], BACK = ["ArrowUp", "PageUp"];

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** A body is a megabyte and more, and it moves by itself. Whoever saves data, asks for less movement or has a slow line keeps the pictures. */
function wantsBody() {
  const line = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return !still() && !line?.saveData && !matchMedia("(prefers-reduced-data: reduce)").matches && (line?.effectiveType ?? "4g") === "4g";
}
/** Until the line is back, or for so many seconds, whichever comes first: `navigator` doesn't notice every line that is dead. */
const lineBack = (seconds: number, end: AbortSignal) => new Promise<void>((done) => {
  const go = () => { clearTimeout(later); removeEventListener("online", go); done(); }, later = setTimeout(go, seconds * 1000);
  addEventListener("online", go, { signal: end }); end.addEventListener("abort", go, { once: true });
});
/** As in the page's own sheet: the picture above, the words below. */
const TALL = "(max-width: 34em), (max-aspect-ratio: 9/10)";
const LATER = [5, 10, 20, 40, 60];
/** Once the page has loaded and has nothing more pressing to do, and the field has had its second to see how fast this device is. */
const inUse = () => new Promise<void>((done) => {
  const quiet = () => setTimeout(() => ("requestIdleCallback" in window ? requestIdleCallback(() => done(), { timeout: 1500 }) : done()), 1100);
  if (document.readyState === "complete") quiet(); else addEventListener("load", quiet, { once: true });
});

/** The scene an address names, or -1. */
const namedIn = (address: string) => STORY.findIndex((s) => `#${s.id}` === new URL(address, location.href).hash);
/** Going Back or Forward puts the page where it was. The name in the address must not move it then. */
let went = false;
if (typeof window !== "undefined") (window as Window & { navigation?: EventTarget }).navigation?.addEventListener("navigate", (e) => { went = (e as Event & { navigationType?: string }).navigationType === "traverse"; });

export function StoryPage({ cards }: { cards: StoryCards }) {
  const field = useField(), light = useLight(), { say, language } = useWords(), read = (line: Line) => (typeof line === "string" ? say(line) : line(language)), own = sayIn(story, language);
  const asked = useAskedState(), online = useOnline(), mic = useMicrophone(), [lost, setLost] = useState<ReadonlySet<PlaceId>>(NONE);
  const track = useRef<HTMLDivElement>(null), scenes = useRef<(HTMLElement | null)[]>([]), breath = useRef(5);
  // Where the pixels are, kept outside React because it changes every frame. `resting` changes only when a scene settles.
  const at = useRef({ x: 0, q: 0, pair: "", resting: 0, now: 0, top: 0, idle: 0, hand: 0, changing: false });
  const [resting, setResting] = useState(0), [now, setNow] = useState(0), [used, setUsed] = useState(false), [long, setLong] = useState<readonly boolean[]>([]), [more, setMore] = useState(false);
  /** The live body. Undefined while it may still come, null when this page keeps its films. */
  const [body, setBody] = useState<Body | null | undefined>(undefined), living = useRef<Body | null | undefined>(undefined), lit = useRef(light);
  const calm = asked === "gentle", bare = asked !== null && BARE.includes(asked);
  /** What is wrong with a scene's picture, if anything: it is still wanted, and could not be fetched. */
  const wrong = (i: number): ScreenState | null => (lost.has(body && STORY[i].live ? "live" : STORY[i].place) || (body === undefined && STORY[i].live && lost.has(emptyOf(STORY[i].live!.place))) ? (online ? "error" : "offline") : null);
  const state: ScreenState = asked ?? (!online ? "offline" : (wrong(0) ?? (mic === "none" ? "no_microphone" : "normal")));
  const path = useMemo<Path>(() => ({ count: STORY.length, stay: MIND }), []);
  /** What stands behind a scene without a body. While the body may still come it is the empty place where it will stand, so nobody else is there first. */
  const film = useCallback((i: number): PlaceId => { const { live, place } = STORY[i]; return live && living.current === undefined && wantsBody() ? emptyOf(live.place) : place; }, []);

  const where = useCallback(() => {
    const el = track.current;
    return reach(el ? (scrollY / Math.max(1, el.offsetHeight - innerHeight)) * screens(path) : 0, path);
  }, [path]);
  const goTo = useCallback((scene: number, instant = false) => {
    const el = track.current;
    if (el) scrollTo({ top: (startOf(Math.min(LAST, Math.max(0, scene)), path) / screens(path)) * (el.offsetHeight - innerHeight), behavior: instant || calm || still() ? "instant" : "smooth" });
  }, [calm, path]);
  /** Where a scene's words begin on a tall screen, and how much of a square picture that leaves to see. */
  const room = useCallback((scene: number) => {
    const el = scenes.current[scene]; if (!field?.tall || !el) return 1;
    return Math.min(el.getBoundingClientRect().top - 6 - innerHeight * 0.06, innerHeight * 0.44) / Math.max(innerWidth, innerHeight / 2);
  }, [field]);

  // the place: the scene you are at, or none
  useEffect(() => {
    if (!field) return;
    field.calm(calm);
    const scene = Math.round(where().x), live = living.current;
    at.current.x = scene;
    if (live?.has(scene) && !bare) { live.enter(scene); void field.go("live"); } else void field.go(bare ? null : film(scene));
    return () => field.calm(false);
  }, [field, bare, calm, where, film]);

  useEffect(() => field?.onLost(setLost), [field]);
  // what is missing is asked for again when the line is back, and now and then in between
  const short = lost.size > 0;
  useEffect(() => {
    if (!field || !short) return;
    const end = new AbortController();
    void (async () => { for (let n = 0; !end.signal.aborted; n++) { await lineBack(LATER[Math.min(n, LATER.length - 1)], end.signal); if (!end.signal.aborted) await field.again(); } })();
    return () => end.abort();
  }, [field, short]);

  // the live body, after everything that makes the page readable
  useEffect(() => {
    if (!field || bare || calm) return;
    const here = at.current, end = new AbortController(); let on = true, mine: Body | null = null, watch: ReturnType<typeof setInterval> | undefined;
    /** Changes what stands behind a scene that is at rest, unless a hand is moving the page: then the next frame shows it anyway. */
    const change = async (to: PlaceId, at_once = false) => { here.changing = true; await field.go(to, { at_once }); here.changing = false; };
    /** The pictures take the page over. `keep` is for a body that may be back. */
    const films = async (keep = false) => {
      if (!on) return;
      const was = living.current, scene = here.resting; living.current = null;
      setBody(null); field.ready(STORY.map((s) => s.place));
      if (scene >= 0 && (was === undefined ? STORY[scene].live : was?.has(scene))) await change(STORY[scene].place);
      if (keep) return;
      mine?.close(); mine = null; clearInterval(watch);
    };
    /** The body takes the page over. */
    const stand = (body: Body, greets: boolean) => {
      const scene = here.resting, first = living.current === undefined; body.light(lit.current); body.enter(body.has(scene) ? scene : 0, greets && scene === 0); if (greets) body.stage.rise(); body.show();
      living.current = body; setBody(body);
      // the lake is the same lake, so nothing changes but that a body gathers on it
      if (scene >= 0 && body.has(scene)) void change("live", first && scene === 0);
    };
    /** Says whether it is worth trying again. */
    const come = async (): Promise<boolean> => {
      if (field.kind !== "full") { await films(); return false; }
      const acts: Acts = STORY.map(({ live }) => { const card = live && cards[live.card]; return card ? { ...live, card } : null; });
      if (!acts[0]) { await films(); return false; }
      const { Body } = await import("./body"); if (!on) return false;
      const made = await Body.open(field, { acts, light: lit.current, scene: Math.max(0, here.resting), room });
      if (!on) { made.close(); return false; }
      mine = made; stand(made, true);
      field.ready(STORY.filter((s, i) => !acts[i]).map((s) => s.place));
      made.onLost((lost) => { if (mine !== made) return; if (lost) void films(true); else if (!living.current) stand(made, false); });
      watch = setInterval(() => { if (mine?.weak) void films(); }, 1000);
      return false;
    };
    void (async () => {
      if (!wantsBody()) return films();
      await inUse();
      for (let n = 0; on; n++) {
        const again = await come().catch(async () => { await films(); return true; }); if (!again || n >= LATER.length) return;
        await lineBack(LATER[n], end.signal);
      }
    })();
    return () => { on = false; end.abort(); clearInterval(watch); mine?.close(); living.current = undefined; setBody(undefined); };
  }, [field, bare, calm, cards, room]);
  useEffect(() => { lit.current = light; living.current?.light(light); }, [light]);

  // the scroll moves the pixels
  useEffect(() => {
    if (!field) return;
    const here = at.current;
    here.pair = "";
    field.over(1);
    field.keep(() => { const scene = scenes.current[Math.round(here.x)]; return scene ? (field.tall ? scene.getBoundingClientRect().top - 6 : wordsEnd(scene) + 12) : 0; });
    const cut = calm || still();
    const stop = field.follow((dt) => {
      here.idle = scrollY === here.top ? here.idle + dt : 0; here.top = scrollY;
      const { x, q } = where(), to = wanted(x, here.idle), live = living.current;
      here.x = here.idle < 0.35 || cut ? follow(here.x, to, dt, cut) : settle(here.x, to, dt);
      const { from, k } = between(here.x, STORY.length), pair = `${from}`, rest = atRest(from, k), near = k < 0.5 ? from : from + 1;
      const [a, b] = live ? live.ends(from, k) : [null, null];
      if (!here.changing || rest < 0) field.hold(a ?? film(from), b ?? film(from + 1), k);
      if (rest === MIND && !cut) { breath.current = here.resting === MIND ? breatheOn(breath.current, q - here.q, here.idle, dt) : 0; live?.breathe(breath.current); }
      here.q = q; live?.fit();
      if (k > 0 && k < 1 && here.pair !== pair) {
        here.pair = pair;
        field.words(titleOf(scenes.current[from]), titleOf(scenes.current[from + 1]));
      }
      // The words lean the way the hand goes, though never onto the title above them, and stand straight again once the hand rests.
      here.hand += ((here.idle < 0.35 ? 1 : 0) - here.hand) * (1 - Math.exp(-dt * 7)); const up = field.tall ? -6 : -16;
      scenes.current.forEach((el, i) => {
        if (!el) return;
        const s = shown(i, from, k, cut ? undefined : here.x);
        el.style.setProperty("--title", s.title ? "1" : "0");
        el.style.setProperty("--words", s.words.toFixed(3));
        el.style.setProperty("--shift", `${(Math.max(up, s.shift) * here.hand).toFixed(1)}px`);
        el.dataset.here = String(s.words > 0.5);
      });
      if (rest !== here.resting) setResting((here.resting = rest));
      if (near !== here.now) setNow((here.now = near));
    });
    return () => { stop(); field.keep(null); field.words(null, null); };
  }, [field, calm, where, film, language]);

  // An address can name a scene: when the page opens, and when the name changes on the page.
  useEffect(() => {
    const go = (instant: boolean) => { const scene = namedIn(location.href); if (scene >= 0 && !went) goTo(scene, instant); };
    const opened = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined, by = () => go(false);
    if (scrollY < 2 && !(opened && opened.type !== "navigate" && performance.now() < 5000)) go(true);
    addEventListener("hashchange", by); return () => removeEventListener("hashchange", by);
  }, [goTo]);

  // A scene whose words are longer than their room scrolls inside, and a sign says so. Which ones do depends on the letters, the language and the window.
  const measure = useCallback(() => {
    const root = track.current, foot = root?.querySelector<HTMLElement>("[data-foot]"), head = foot?.closest("header"); if (!root || !foot || !head) return;
    const tall = matchMedia(TALL).matches, under = Math.max(...[...head.children].filter((e) => e !== foot).map((e) => e.getBoundingClientRect().bottom)) + 6;
    const least = tall ? Math.max(under, innerHeight * 0.275) : under, end = tall ? foot.offsetHeight + 8 : innerHeight < 560 ? 4 : 20; root.style.setProperty("--least", `${Math.round(least)}px`); root.style.setProperty("--foot", `${end}px`);
    const over = scenes.current.map((el, i) => !!el && heightOf(el) > innerHeight - least - (tall && !i ? 8 : end) + 1), here = scenes.current[at.current.now];
    setLong((was) => (was.length === over.length && was.every((v, i) => v === over[i]) ? was : over)); setMore(!!here && over[at.current.now] && here.scrollTop + here.clientHeight < here.scrollHeight - 6);
  }, []);
  useEffect(() => {
    const watch = new ResizeObserver(measure); for (const e of track.current?.querySelectorAll("header, [data-foot]") ?? []) watch.observe(e); for (const el of scenes.current) if (el) { watch.observe(el); for (const c of el.children) watch.observe(c); }
    addEventListener("resize", measure); return () => { watch.disconnect(); removeEventListener("resize", measure); };
  }, [measure, language, state, lost]);
  // each scene begins at its beginning
  useEffect(() => { scenes.current.forEach((el, i) => { if (el && i !== now) el.scrollTop = 0; }); measure(); }, [now, long, measure]);
  const onward = useCallback((way: 1 | -1) => { const el = scenes.current[at.current.now]; el?.scrollBy({ top: way * el.clientHeight * 0.7, behavior: still() ? "instant" : "smooth" }); }, []);

  // The keyboard moves a scene at a time. Nothing else ever moves the page: it stays where the hand left it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (e.altKey || e.ctrlKey || e.metaKey || (e.key === " " && target.closest("button, a"))) return;
      const step = FORWARD.includes(e.key) ? (e.shiftKey ? -1 : 1) : BACK.includes(e.key) ? -1 : 0;
      const inside = step ? scenes.current[at.current.now] : null;
      if (inside && long[at.current.now] && (step > 0 ? inside.scrollTop + inside.clientHeight < inside.scrollHeight - 6 : inside.scrollTop > 6)) { e.preventDefault(); return onward(step > 0 ? 1 : -1); }
      const to = step ? Math.round(where().x) + step : e.key === "Home" ? 0 : e.key === "End" ? LAST : null;
      if (to === null || to < 0 || to > LAST) return;
      e.preventDefault();
      goTo(to);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [goTo, where, long, onward]);

  const here = useHere() && SWITCHES.flows, behind = useMemo(() => ({ body, breath: () => breath.current }), [body]);
  const tryLabel = say(state === "no_microphone" ? "first.try.typing" : "first.try");
  const tryIt = state === "offline" ? <Button main disabled>{tryLabel}</Button> : <ButtonLink main href="/try">{tryLabel}</ButtonLink>;
  /** The walk is the shorter way to see it all, and leads to the example itself at its end. */
  const demo = sayIn(tour, language)("tour.try"), look = SWITCHES.tour ? <Link href="/demo" prefetch={false}>{demo}</Link> : <Link href="/example" prefetch={false}>{sayIn(front, language)("front.example")}</Link>;

  return (
    <div ref={track} data-first="" className={css.story} data-story={body ? "body" : body === null ? "films" : "waiting"} style={{ "--apart": APART } as CSSProperties}>
      {STORY.map((s, i) => <i key={s.id} className={first.stop} style={i === MIND ? { "--apart": APART + STAY } as CSSProperties : undefined} aria-hidden="true" />)}
      <div className={first.stage}>
        <header className={`${first.header} ${css.head}`}>
          <Mark />
          <LightSwitch />
          {SWITCHES.flows && <Help sign />}
          {/* one tap away in every scene. The first one has them beside its button. */}
          <span className={css.quiet} data-foot="" data-in={now > 0 || undefined}>{look}<Link href="/film" prefetch={false}>{say("preview.film.link")}</Link></span>
          <span className={`${first.top} ${css.top}`} data-last={now === LAST || undefined} data-in={(now > 0 && (now < LAST || long[LAST])) || undefined}>{state !== "offline" && <ButtonLink main small href="/try">{tryLabel}</ButtonLink>}</span>
          {here ? <ButtonLink small href="/home" className={first.signin}>{say("home.today.go")}</ButtonLink> : <ButtonLink small href="/account" className={first.signin}>{say("first.sign_in")}</ButtonLink>}
        </header>
        {body && !bare && <Touch body={body} on={resting === 0} name={own("story.figure")} used={() => setUsed(true)} />}
        <Behind value={behind}>
          <main id="words">
            {STORY.map(({ id, title, text, Demo }, i) => {
              const Title = i ? "h2" : "h1", trouble = i ? wrong(i) : state, note = trouble && NOTES[trouble];
              return (
                <article key={id} id={id} className={`${first.scene} ${css.scene}`} data-note={!!note || undefined} data-over={long[i] ? (more && i === now ? "more" : "end") : undefined} onScroll={measure} ref={(el) => { scenes.current[i] = el; }} onFocus={() => { if (Math.round(where().x) !== i) goTo(i); }}>
                  <Title className={first.title}>{read(title)}</Title>
                  <p className={first.text}>{read(text)}</p>
                  {Demo && <Demo on={resting === i} scene={i} />}
                  {note && (
                    <p className={`${first.note} ${css.trouble}`} role={i === now ? "status" : undefined} data-state={trouble}><i aria-hidden="true" />
                      <span>{say(note)}{trouble === "error" && <button type="button" onClick={() => location.reload()}>{say("state.try_again")}</button>}</span>
                    </p>
                  )}
                  {i === 0 && (!body || bare) && <p className="unseen">{own("story.figure")}</p>}
                  {i === 0 && <div className={`${first.actions} ${css.ways} ${css.wide}`}>{tryIt}{SWITCHES.tour ? <span className={css.demo}><ButtonLink href="/demo">{demo}</ButtonLink></span> : look}<Link href="/film" prefetch={false}>{say("preview.film.link")}</Link></div>}
                  {i === 0 && <Languages className={css.languages} />}
                  {i === LAST && <><div className={`${first.actions} ${css.ways} ${css.end}`}>{tryIt}</div><small className={`${first.small} ${css.small}`}>{say("first.rhythm.small")}</small><nav className={first.foot}><PlainLinks /><Link href="/credits" prefetch={false}>{say("credits.link")}</Link></nav></>}
                </article>
              );
            })}
          </main>
        </Behind>
        {body && !bare && now === 0 && <p className={css.hint} data-aside="" aria-hidden="true"><span data-in={!used || undefined}>{own("story.touch")}</span></p>}
        <button type="button" className={css.more} data-more="" data-first-one={now === 0 || undefined} data-in={more || undefined} tabIndex={-1} aria-hidden="true" onClick={() => onward(1)}>{own("story.more")}<i /></button>
        <nav className={`${first.dots} ${css.dots}`} aria-label={say("first.scenes")}>
          {STORY.map((s, i) => <button key={s.id} type="button" aria-label={read(s.title)} aria-current={i === now || undefined} onClick={() => goTo(i)}><i /></button>)}
        </nav>
      </div>
    </div>
  );
}

/** The height a scene's words need. They are added up, because what runs out at the top of a scene isn't in `scrollHeight`. */
const heightOf = (scene: HTMLElement) => [...scene.children].reduce((sum, c) => { const s = getComputedStyle(c); return s.display === "none" || c.className === "unseen" ? sum : sum + (c as HTMLElement).offsetHeight + (parseFloat(s.marginTop) || 0) + (parseFloat(s.marginBottom) || 0); }, 0);
/** The right edge of what is really written, which is often short of the column. */
const wordsEnd = (scene: HTMLElement) => Math.max(...[...scene.querySelectorAll(":scope > :not([data-aside])")].map((el) => el.getBoundingClientRect().right));
const titleOf = (scene: HTMLElement | null) => scene?.querySelector<HTMLElement>("h1, h2") ?? null;
