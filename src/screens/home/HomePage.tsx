"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { emptyDays } from "@/device/catchup";
import { useCouncil } from "@/device/council";
import { heldBy, openTaal, useCards, useFood, useMinute, usePlan, useTaal } from "@/device/taal";
import { useField, type PlaceId } from "@/field";
import type { Sign } from "@taal/rules";
import { dayOf } from "@taal/store";
import { CatchUp } from "../catchup/CatchUp";
import { Coach, signTries, Urgent } from "../coach";
import { useExample } from "@/device/example";
import { BuddyLine } from "../buddy/BuddyLine";
import { EveningLine } from "../evening/EveningLine";
import { SleepAsk } from "../sleep/SleepAsk";
import { FromHome } from "../lend/FromHome";
import { comingBack } from "../move/easy";
import { placeFor } from "../move/workout";
import { dayWords } from "../progress/dates";
import { beaten, Button, ButtonLink, Header, Icon, IconButton, Realms, Tabs, Week, WhyThis } from "../parts";
import { FIRST_LOOK } from "../setup/PersonStep";
import { Ideas } from "../week/Ideas";
import { useAskedState, useMicrophone, useOnline, type ScreenState } from "../shell/state";
import { usePieces } from "../shell/usePieces";
import { useStage } from "../shell/useStage";
import { useMore } from "../shell/more";
import { useWords, type WordKey } from "../shell/words";
import type { Entry, RealmId, Tab, TabId } from "./day";
import { OneQuestion } from "./OneQuestion";
import { setHere } from "./here";
import { laterAsk } from "./later";
import { SWITCHES } from "@/switches";
import flows from "../../../content/words/new/flows.json";
import home from "../../../content/words/new/home.json";
import welcome from "../../../content/words/new/welcome.json";
import css from "./home.module.css";
import { realDay } from "./real";
import { sampleDay } from "./sample";
import { Today } from "./Today";
import { useSampleTalk } from "./useSampleTalk";
import { useTalk, useUnread } from "./useTalk";

const REALMS: readonly RealmId[] = ["move", "food", "mind", "health"];
/** `/home?catchup` opens on the talk about missed days. The week and the progress page lead there. */
const nothing = () => () => {}, sentToCatchUp = () => new URLSearchParams(location.search).has("catchup");
const NOTES: Partial<Record<ScreenState, WordKey>> = { offline: "home.offline", error: "home.error", no_microphone: "home.no_microphone" };

/** The person's own day once setup is done, and a sample until then. The page always says which it is. */
function useOwnDay() {
  const asked = useAskedState(), online = useOnline(), mic = useMicrophone(), { say, language } = useWords(), taal = useTaal(), cards = useCards(), food = useFood(), now = useMinute();
  const held = useMemo(() => heldBy(taal, cards, now), [taal, cards, now]), own = !asked && Boolean(taal.profile?.ready_at);
  usePlan(own ? held : null, taal); useCouncil(own ? held : null, taal, language);
  // Until the device has answered we don't know whose day it is.
  const state: ScreenState = asked ?? (taal.failed && own && !held ? "error" : (!taal.ready && !taal.failed) || (own && !held) ? "loading" : !online ? "offline" : mic !== "ready" ? "no_microphone" : "normal");
  // Nothing is said about the days in between, and nobody is asked about them.
  const back = SWITCHES.welcome && own && held !== null && comingBack(held, taal.plan), { say: hello } = useMore(welcome), { say: done } = useMore(home), greeting = back ? hello("back.next") : undefined;
  const day = useMemo(() => (own && held ? realDay({ held, plan: taal.plan, welcome: greeting, rest: SWITCHES.flows ? done("home.done.rest") : undefined, signal: online, small: food.words, dish: (id) => food.dishes[id] ?? id.replaceAll("_", " ") }, say) : sampleDay(say, state)), [own, held, taal.plan, greeting, online, food, say, state, done]);
  return { asked, state, day, back, own: own && Boolean(held), later: own && held ? laterAsk(held, taal.store?.asked() ?? {}) : null, held, plan: taal.plan, food, online, cards, look: taal.profile?.look ?? FIRST_LOOK.woman };
}
/** One tap in Today: a medicine taken, a walk done, a guess confirmed, a log taken back. */
async function tick(e: Entry, what: "tick" | "sure" | "remove") {
  const store = await openTaal();
  if (what === "sure") for (const id of e.logs ?? []) await store.fix(id, {});
  else if (what === "remove") for (const id of e.logs ?? []) await store.remove(id);
  else if (e.tick && "dose" in e.tick) await store.add({ kind: "dose", data: { medicine: e.tick.dose, taken: true }, source: "tap", sure: "said" });
  else if (e.tick) {
    const plan = e.tick.plan, item = store.week().find((i) => i.id === plan), minutes = Number(item?.what.split(" ")[1]) || 10;
    const log = await store.add({ kind: "workout", data: { name: "walk", minutes, sets: 0 }, source: "tap", sure: "said" });
    await store.setPlanItem(plan, "done", log.id);
  }
}

export function HomePage() {
  const field = useField(), { say, language } = useWords(), example = useExample();
  const { asked, state, day, back, own, later, held, plan, food, online, cards, look } = useOwnDay();
  const [realm, setRealm] = useState<RealmId>("move"), [tabs, setTabs] = useState<Partial<Record<RealmId, TabId>>>({}), [forming, setForming] = useState<RealmId | null>(null);
  const tab = day.realms[realm].find((t) => t.id === tabs[realm]) ?? day.realms[realm][0];

  // the person's own body, once there is one. Until setup is done the films show somebody else
  const shows = (t: Tab) => t.shows?.map((id) => cards.find((c) => c.id === id)).find(Boolean), here = shows(tab), standIn = here ?? shows(day.realms.move[0]);
  const { stage, body: figure } = useStage({ person: own ? look : null, first: standIn, place: placeFor(standIn), own: { away: !here } });
  const live = own && Boolean(standIn) && figure !== "missing", doing = useRef("");
  useEffect(() => { if (figure === "ready") { void stage.current?.soon("gym"); void stage.current?.soon("lake"); } }, [figure, stage]);
  // the plan may have moved on while the page was open
  useEffect(() => {
    if (figure !== "ready") return;
    if (!doing.current) { doing.current = standIn?.id ?? ""; return; }
    if (!here || doing.current === here.id) return;
    doing.current = here.id;
    void field?.go("live", { turn: () => stage.current?.become(here, placeFor(here)) });
  }, [figure, standIn, here, field, stage]);

  const page = useRef<HTMLDivElement>(null), column = useRef<HTMLElement>(null), top = useRef<HTMLElement>(null), foot = useRef<HTMLElement>(null), next = useRef<HTMLParagraphElement>(null);
  const words = useRef(new Map<RealmId, HTMLElement>()), realmNames = useMemo(() => REALMS.map((id) => ({ id, name: say(`home.${id}`) })), [say]);
  // With the flows on: somebody who trains at home isn't told "Gym", a visitor is led to their own plan, and a first day asks nothing about the days before it.
  const { say: more } = useMore(flows), place = SWITCHES.flows && own ? held?.profile.setup.place : undefined, visitor = SWITCHES.flows && !own && state !== "loading" && !asked, newcomer = SWITCHES.flows && own && held !== null && dayOf(held.profile.ready_at!, held.zone) === dayOf(held.now, held.zone);
  const tabNames = useMemo(() => day.realms[realm].map((t) => ({ id: t.id, name: say(t.id === "gym" && (place === "home" || place === "outside") ? `setup.place.${place}` : (`home.${realm}.${t.id}` as WordKey)) })), [day, realm, say, place]);
  const wordRef = useCallback((id: RealmId, el: HTMLElement | null) => { if (el) words.current.set(id, el); else words.current.delete(id); }, []);

  const canHear = state !== "no_microphone" && state !== "offline", { talk, actions } = useSampleTalk(), router = useRouter(), [signs, setSigns] = useState(false);
  const dish = useCallback((id: string) => food.dishes[id] ?? id.replaceAll("_", " "), [food]), real = useTalk({ held, plan, dish, online, back }), { shown, it } = real;
  const { stuck, begin: run } = usePieces();
  useUnread(own ? held : null, dish, online, (sign) => void real.begin("health", false, { sign }));
  // the days somebody missed, told in one go. It takes the place of the first page until it is closed
  const sent = useSyncExternalStore(nothing, sentToCatchUp, () => false), [catching, setCatching] = useState<boolean | null>(null), catchUp = own && held !== null && (catching ?? sent);
  const endCatchUp = () => { setCatching(false); if (sentToCatchUp()) history.replaceState(history.state, "", location.pathname); };
  const missed = own && held && !back ? emptyDays(held.entries, dayOf(held.profile.ready_at!, held.zone), dayOf(held.now, held.zone)) : [];
  const talking = (own ? shown?.state ?? "away" : talk.state) !== "away";

  // the place behind: the one you came from breaks up into this one
  useEffect(() => { if (SWITCHES.flows && state !== "loading" && !asked) setHere(own); }, [state, asked, own]);
  const arrive = useRef<PlaceId>(tab.place), filmed = !live || !here, known = Boolean(asked) || state !== "loading";
  useEffect(() => { arrive.current = tab.place; });
  useLayoutEffect(() => {
    if (field && known && filmed) void field.go(arrive.current).then(() => field.ready(["gym", "temple", "thali", "bank", "reeds"]));
    if (field && known && !filmed) field.ready(["thali"]);
  }, [field, known, live]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    if (!field) return;
    const back = () => Math.min(1, scrollY / (innerHeight * 0.8));
    field.over(0.35);
    field.back(back);
    field.keep(() => {
      const panel = page.current!.querySelector("[role=dialog]")!.getBoundingClientRect(), { here } = field.orb;
      if (field.tall) {
        const words = top.current!.getBoundingClientRect().top - 6, edge = words + (panel.top + 16 - words) * here;
        stage.current?.room(Math.min(edge - innerHeight * 0.06, innerHeight * 0.4) / Math.max(innerWidth, innerHeight / 2));
        return edge;
      }
      stage.current?.room(1);
      const written = Math.max(...[...top.current!.children, foot.current!].map((el) => el.getBoundingClientRect().right));
      const words = written + (column.current!.getBoundingClientRect().right - written) * back();
      return 12 + words + Math.max(0, panel.right + 16 - words) * here;
    });
    return () => { field.keep(null); field.back(null); field.speed(1); };
  }, [field, stage]);

  const go = (id: RealmId, wanted: Tab) => {
    const card = live ? shows(wanted) : undefined, waits = !field || (card && figure !== "ready"), other = card && doing.current !== card.id;
    setForming(id !== realm && !waits ? id : null);
    if (waits) return;
    if (card) doing.current = card.id;
    void field.go(card ? "live" : wanted.place, { word: id !== realm ? words.current.get(id) : null, landed: () => setForming((now) => (now === id ? null : now)), ...(card && other && { turn: () => stage.current?.become(card, placeFor(card)) }) });
  };
  const chooseRealm = (id: RealmId) => { if (id === realm) return; go(id, day.realms[id].find((t) => t.id === tabs[id]) ?? day.realms[id][0]); setRealm(id); };
  const chooseTab = (id: TabId) => { go(realm, day.realms[realm].find((t) => t.id === id)!); setTabs({ ...tabs, [realm]: id }); };

  const talkNow = () => { scrollTo({ top: 0, behavior: "instant" }); if (own) run(() => real.begin(realm, canHear)); else actions.open(); };
  const from = () => [...words.current.values(), ...(next.current ? [next.current] : [])];
  const body = () => (field?.tall ? { x: innerWidth * 0.36, y: innerHeight * 0.1, w: innerWidth * 0.32, h: innerHeight * 0.24 } : { x: innerWidth * 0.7, y: innerHeight * 0.22, w: innerWidth * 0.18, h: innerHeight * 0.5 });
  const note = stuck ? "state.stuck" as const : NOTES[state], loading = state === "loading", failed = state === "error", types = (!own && !loading) || state === "no_microphone" || state === "offline";
  const reasons = !loading && !failed && tab.why.length > 0;
  const goLabel = say(`home.go.${tab.go}`);

  return (
    <div ref={page} className={css.home} data-home="" data-flow={SWITCHES.flows || undefined} data-talking={talking || undefined}>
      <main id="words" ref={column} className={css.column} inert={talking}>
        {catchUp ? <CatchUp held={held} dish={dish} online={online} canHear={state !== "no_microphone"} top={top} foot={foot} onClose={endCatchUp} onDanger={(sign) => { endCatchUp(); void real.begin("health", false, { sign: sign as Sign }); }} /> : <>
        <div className={css.one}>
          <Header className={css.header} to={own && SWITCHES.flows ? "/home" : "/"}>
            {visitor || (SWITCHES.flows && loading) ? null : own || asked ? <Link href="/progress" prefetch={false}>{say("home.progress")}</Link> : <Link href="/setup" prefetch={false} className={css.setup}>{say("home.setup")}</Link>}
            <Link href="/you" prefetch={false}>{say("home.you")}</Link>
          </Header>
          <section ref={top} className={css.now} aria-busy={loading || undefined} data-bare={!reasons || undefined}>
            <h1 className="unseen">{say("app.name")}</h1>
            <Realms label={say("home.realms")} realms={realmNames} chosen={realm} forming={forming} onChoose={chooseRealm} wordRef={wordRef} />
            <Tabs tabs={tabNames} chosen={tab.id} onChoose={chooseTab}>{day.gentle && <span className={css.gentle}>{say("home.gentle")}</span>}</Tabs>
            {loading ? <p className={css.next} role="status"><Waiting />{say("home.loading")}</p> : failed ? <p className={css.next} role="alert">{say("home.error")}</p> : (
              <p key={tab.next} ref={next} className={css.next} aria-live="polite">{tab.next}</p>
            )}
            {reasons && <WhyThis key={`${realm}${tab.id}`} reasons={tab.why} />}
            <div className={css.do}>
              {failed ? <Button main onClick={() => location.assign(location.pathname)}>{say("state.try_again")}</Button>
                : visitor ? <ButtonLink main href="/setup">{more("flows.home.own")}</ButtonLink>
                : tab.href && !loading ? <ButtonLink main href={tab.href}>{goLabel}</ButtonLink>
                : <Button main disabled={loading} onClick={talkNow}>{goLabel}</Button>}
              <IconButton icon={types ? "type" : "mic"} name={say(types ? "home.type" : "home.mic")} disabled={loading} onClick={talkNow} />
              {own && realm === "food" && tab.id === "today" && !loading && <Link className={css.photo} href="/plate" prefetch={false} aria-label={say("plate.open")} title={say("plate.open")}><Icon name="camera" size={24} /></Link>}
              {visitor && !note && <p className={css.note}><i aria-hidden="true" />{more("flows.home.sample")}</p>}
              {note && !failed && <p className={css.note} role="status"><i aria-hidden="true" />{say(note)}</p>}
            </div>
          </section>
          <footer ref={foot} className={css.foot} data-sample={day.sample || undefined}>
            {!loading && !failed && SWITCHES.flows && own ? <Link className={css.week} href="/week" prefetch={false}><Week beats={day.beats} />{more("flows.week")}</Link> : !loading && !failed && <><Week beats={day.beats} /><span className={css.count}>{say("home.count", { done: beaten(day.beats) })}</span></>}
            {day.sample && !failed && !loading && <span className={css.sample}>{say("home.sample")}</span>}
            <a href="#today">{say("home.today.go")}<Icon name="down" size={12} /></a>
          </footer>
        </div>
        <Today day={day} state={own && !day.today.length ? "empty" : state} onTalk={talkNow} onTick={(e, what) => void tick(e, what)}>{own && held && <BuddyLine now={held.now} className={css.missed} />}{own && held && !newcomer && <SleepAsk held={held} className={css.missed} />}{own && held && <FromHome held={held} plan={plan} />}{own && held && <Ideas day={dayOf(held.now, held.zone)} />}{own && held && <EveningLine now={held.now} className={css.missed} />}{own && held && !back && !newcomer && !example && <section className={css.missed}><p>{missed.length ? say("catch.open.text", { days: new Intl.ListFormat(language === "od" ? "or" : language, { type: "conjunction" }).format(missed.map((d) => dayWords(d, language, { weekday: "long" }))) }) : say("catch.open.any")}</p><Button small onClick={() => setCatching(true)}>{say("catch.open")}</Button></section>}{own && held && later && !example && <OneQuestion key={later} id={later} held={held} />}</Today>
        </>}
      </main>
      {own ? (
        <Coach
          state={shown?.state ?? "away"} level={it?.level} heard={shown?.heard} reply={shown?.reply} did={shown?.did} calls={shown?.calls} note={real.note} allTries={real.signs || Boolean(shown?.choices.length)} urgent={SWITCHES.flows && real.signs ? <Urgent /> : undefined}
          mic={!online ? "offline" : state === "no_microphone" ? "none" : shown?.mic ?? "off"} tries={real.tries} from={from} body={body}
          onArrived={() => it?.arrived()} onLeft={() => it?.left()} onClose={() => it?.leave()} onMic={() => it?.toggleMic()} onSend={(t) => it?.type(t)} onTry={real.tap}
        />
      ) : (
        <Coach
          state={talk.state} heard={talk.heard} reply={talk.reply} calls={talk.calls} note={say("sample.talk")} allTries={signs} urgent={SWITCHES.flows && signs ? <Urgent /> : undefined} mic="none" from={from} body={body}
          tries={talk.state === "danger" ? [] : signs ? signTries(language, say("try.go.back")) : [{ id: "one", name: say("first.try") }, { id: "sign", name: say("try.go.sign") }]}
          onArrived={actions.arrived} onLeft={actions.left} onClose={() => { setSigns(false); actions.close(); }} onSend={(t) => { setSigns(false); actions.send(t); }}
          onTry={(id) => { if (id === "one") return router.push("/try"); setSigns(id === "sign"); if (id.startsWith("sign:")) actions.danger(id.slice(5) as Sign); }}
        />
      )}
    </div>
  );
}

/** Seven squares filling one after another, while the day is on its way. */
const Waiting = () => <span className={css.waiting} aria-hidden="true">{Array.from({ length: 7 }, (_, i) => <i key={i} style={{ animationDelay: `${i * 0.12}s` }} />)}</span>;
