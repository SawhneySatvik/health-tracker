"use client";
import { dayOf, forget, type Medicine, type Profile } from "@taal/store";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { deleteAll, downloadAll, Refused, useAccount } from "@/device/account";
import { calendar, giveFile } from "@/device/calendar";
import { heldBy, openTaal, tellTaal, useCards, useMinute, useTaal, zoneHere } from "@/device/taal";
import { useExample } from "@/device/example";
import { BuddyRow, useBuddyRow } from "../buddy/BuddyRow";
import { Help } from "../buddy/Help";
import { Notify, useNotifyRow } from "../buddy/Notify";
import { RingRow, useRingRow } from "../ring/RingRow";
import { MedicineNews } from "../account/News";
import { AmmaRow, useAmmaLine } from "../amma/AmmaRow";
import { Hands } from "../body";
import { Button, ButtonLink, Header } from "../parts";
import { useAllergyName } from "../setup/Extra";
import { FIRST_LOOK } from "../setup/PersonStep";
import { StepForm } from "../setup/StepForm";
import { answerRest, needsDoctor, screenOf, stepsFor, tooYoung, yesOf, type Step } from "../setup/steps";
import { useDanger } from "../setup/useDanger";
import form from "../setup/setup.module.css";
import { PlainLinks } from "../plain/Links";
import { byModels, LANGUAGES, shortDays, webName } from "../shell/languages";
import { show, useClear, useStage } from "../shell/useStage";
import { Unopened } from "../shell/Unopened";
import { chooseLanguage, useWords, type WordKey } from "../shell/words";
import { SWITCHES } from "@/switches";
import { Changed, planWay, useChange, type Told } from "../week/Changed";
import { dayPairs, setupPairs } from "../week/pairs";
import { bodyName } from "../week/words";
import css from "./you.module.css";

type Row = "amma" | "buddy" | "notify" | "ring" | "about" | "person" | "goal" | "time" | "place" | "food" | "health" | "medicines" | "coach" | "remind" | "remembered" | "language" | "account" | "data";
const hash = () => location.hash.slice(1), noHash = () => "", onHash = (tell: () => void) => { addEventListener("hashchange", tell); return () => removeEventListener("hashchange", tell); };
const TALK = ["full", "less", "counts"] as const;

/** Everything Taal knows about someone, one line each. A line opens to be changed, and "/you#medicines" opens that one. */
export function YouPage() {
  const { say, language } = useWords(), router = useRouter(), taal = useTaal(), cards = useCards(), now = useMinute();
  const { profile: p, store } = taal, { owner } = useAccount(), signed = Boolean(owner || (store && !store.person().local)), sent = store?.connected() ?? false, held = useMemo(() => heldBy(taal, cards, now), [taal, cards, now]), ready = Boolean(p?.ready_at), amma = useAmmaLine(), allergy = useAllergyName(), example = useExample(), buddy = useBuddyRow(), notify = useNotifyRow(), ring = useRingRow();
  const linked = useSyncExternalStore(onHash, hash, noHash), [picked, setPicked] = useState<Row | "" | null>(null), open = picked ?? linked;
  const danger = useDanger(), [note, setNote] = useState<WordKey | null>(null), [sure, setSure] = useState(false);

  // the body sits quietly, and stands up when it is what you are changing
  const move = cards.find((c) => c.id === (open === "person" ? "squat" : "easy_seat")) ?? cards.find((c) => c.id === "squat"), column = useRef<HTMLElement>(null);
  const { stage, body } = useStage({ person: p && (p.look ?? FIRST_LOOK.woman), first: move, place: "lake" });
  useClear(stage, column);
  useEffect(() => { const s = stage.current; if (body !== "ready" || !s || !move) return; if (s.plays !== move.id) show(s, move); }, [body, move, stage]);
  // a link to one line brings it into view once there is something to see
  useEffect(() => { if (p && linked) document.getElementById(`row-${linked}`)?.scrollIntoView({ block: "center" }); }, [p === null, linked]); // eslint-disable-line react-hooks/exhaustive-deps

  const { told, tell: showChange, undo } = useChange(), dayName = shortDays(language);
  // Under 18 no week is made: what they change is kept, and nothing is planned from it.
  const keep = (change: (now: Profile) => Partial<Profile>) => (tooYoung(p!.birth_year) ? openTaal().then((s) => s.saveProfile(change(s.profile()))).then(() => false) : tellTaal(change, held!));
  const tell = (change: (now: Profile) => Partial<Profile>) => { showChange(null); if (held) void keep(change).then((again) => setNote(again ? "you.replanned" : "you.saved"), () => setNote("you.failed")); };
  // other days or minutes plan the week again: the old and the new beside each other, and one way back. Two quick taps count as one change
  const retime = async (change: (now: Profile) => Partial<Profile>): Promise<Told | null> => {
    const s = await openTaal(), plan = s.week(), { setup } = s.profile(), again = await keep(change), now = s.week(), next = s.profile().setup;
    const pairs = [...setupPairs(setup, next, say), ...dayPairs(plan, now, { cards, say, dayName: (d) => dayName.format(new Date(`${d}T12:00:00Z`)) })];
    return pairs.length ? { is: "changed", title: say(again ? "you.replanned" : "you.saved"), pairs, way: planWay(s, plan, now, { days: setup.days, minutes: setup.minutes }) } : null;
  };
  const time = (change: (now: Profile) => Partial<Profile>) => { if (held) void retime(change).then(showChange, () => showChange({ is: "failed" })); };
  // What a tap opens is on the screen, also when the row stands at the lower edge.
  useEffect(() => { if (picked) requestAnimationFrame(() => document.getElementById(`row-${picked}`)?.scrollIntoView({ block: "nearest" })); }, [picked]);
  const flip = (r: Row) => { setPicked(open === r ? "" : r); setNote(null); setSure(false); };
  const step = (s: Exclude<Step, "week">) => <StepForm step={s} profile={p!} save={SWITCHES.flows && s === "time" ? time : tell} hear={danger.hear} light={(w) => { if (move) stage.current?.obey({ do: "show", moment: move.moments[0].id, loop: "whole", light: w }); }} />;

  const open6 = p ? screenOf(p).slice(0, 6).some((a) => a === null) : false, concerns = p?.concerns.filter((c) => c.state !== "gone") ?? [], own = concerns.filter((c) => c.kind !== "allergy"), facts = store?.facts().filter((f) => f.state === "kept" && f.fact) ?? [];
  const value: Partial<Record<Row, string>> = p ? {
    about: [p.name, p.birth_year].filter(Boolean).join(", "), person: say(`try.${(p.look ?? FIRST_LOOK.woman).shape}`), goal: p.setup.goal && say(`setup.goal.${p.setup.goal}`),
    time: p.setup.days && p.setup.minutes ? say("you.plan.time", { days: p.setup.days, minutes: p.setup.minutes }) : undefined, place: p.setup.place && say(`setup.place.${p.setup.place}`),
    food: [p.setup.food_type && say(`setup.food.${p.setup.food_type}`), ...concerns.filter((c) => c.kind === "allergy").map((c) => say("you.food.without", { what: allergy(c.what) }))].filter(Boolean).join(", "),
    health: own.length ? own.map((c) => bodyName(c.what, say)).join(", ") : open6 ? say("you.health.open") : needsDoctor(p) ? say(`setup.health.${(screenOf(p).findIndex((a) => a === true) + 1) as 1}`) : say("you.health.none"),
    medicines: p.medicines.filter((m: Medicine) => m.active).map((m) => m.name).join(", ") || say("you.medicines.none"), coach: say(`you.coach.${p.talk_level}`), remind: say("you.remind.sum"),
  } : {};
  const lines: { id: Row; name: string; value?: string; inside: () => ReactNode }[] = [
    ...(p && ready ? [
      { id: "about" as const, name: say("you.name"), inside: () => step("about") }, { id: "person" as const, name: say("you.person"), inside: () => step("person") },
      { id: "goal" as const, name: say("you.goal"), inside: () => step("goal") }, { id: "time" as const, name: say("you.time"), inside: () => <>{step("time")}{SWITCHES.flows && <Changed here told={told} onUndo={undo} />}</> },
      { id: "place" as const, name: say("you.place"), inside: () => step("place") },
      { id: "food" as const, name: say("you.food"), inside: () => <>{step("food")}{p.marks.some((m) => m.kind === "no_weight_goals") && <p className={css.more}>{say("you.food_off")} <button type="button" onClick={() => tell((q) => ({ marks: q.marks.filter((m) => m.kind !== "no_weight_goals") }))}>{say("you.food_on")}</button></p>}</> },
      { id: "health" as const, name: say("you.health"), inside: () => <>
        {step("health")}
        {/* a tick is kept at once. One that is taken away leaves its question open, and only this button says no */}
        {open6 && <div className={css.do}><Button small main onClick={() => tell(answerRest)}>{say(yesOf(p).length ? "setup.health.some" : "setup.health.none")}</Button></div>}
        {(stepsFor(p).includes("more") || screenOf(p)[6] === true) && step("more")}
        <h2>{say("setup.active")}</h2>{step("active")}
      </> },
      { id: "medicines" as const, name: say("you.medicines"), inside: () => step("medicines") },
      ...(SWITCHES.amma && !example ? [{ id: "amma" as const, ...amma, inside: () => <AmmaRow /> }] : []),
      { id: "coach" as const, name: say("you.coach"), inside: () => <><div className={form.chips} role="group" aria-label={say("you.coach")}>{TALK.map((t) => <button key={t} type="button" aria-pressed={p.talk_level === t} onClick={() => tell(() => ({ talk_level: t }))}>{say(`you.coach.${t}`)}</button>)}</div><small>{say("you.coach.text")}</small></> },
      { id: "remind" as const, name: say("you.remind"), inside: () => <Reminders profile={p} plan={taal.plan} /> },
      ...(facts.length ? [{ id: "remembered" as const, name: say("you.remembered"), value: String(facts.length), inside: () => <ul className={form.list}>{facts.map((f) => <li key={f.id}><span>{f.fact}</span><button type="button" className={form.skip} aria-label={say("you.forget", { fact: f.fact! })} onClick={() => void store!.saveFacts(forget(store!.facts(), f.id))}>{say("you.forget.do")}</button></li>)}</ul> }] : []),
    ] : []),
    ...(p ? [
      ...(SWITCHES.buddy ? [{ id: "buddy" as const, ...buddy, inside: () => <BuddyRow /> }] : []),
      ...(SWITCHES.push && signed ? [{ id: "notify" as const, ...notify, inside: () => <Notify /> }] : []),
      ...(SWITCHES.ring ? [{ id: "ring" as const, ...ring, inside: () => <RingRow /> }] : []),
      { id: "language" as const, name: say("app.language"), value: LANGUAGES.find((l) => l.id === language)!.name, inside: () => <><div className={form.chips} role="group" aria-label={say("app.language")}>{LANGUAGES.filter((l) => l.ready).map((l) => <button key={l.id} type="button" lang={webName(l.id)} aria-pressed={language === l.id} onClick={() => void chooseLanguage(l.id)}>{l.name}</button>)}</div>{byModels(language) && <small>{say("app.language.checked")}</small>}</> },
      { id: "account" as const, name: say("account.row"), value: owner ?? say("account.row.none"), inside: () => <><p>{say(sent ? "account.row.on" : signed ? "account.row.off" : "account.row.text")}</p><div className={css.do}><ButtonLink small href="/account">{say(signed ? "account.row.open" : "first.sign_in")}</ButtonLink></div></> },
      { id: "data" as const, name: say("you.data"), value: say("you.data.sum", { n: taal.entries.length }), inside: () => <>
        <p>{say(signed ? "account.data.text" : "you.data.text")}</p>
        {!sure ? <div className={css.do}><Button small onClick={() => void downloadAll().then((f) => { giveFile(f.name, f.type, f.text); if (!f.whole) setNote("account.part"); }, () => setNote("you.failed"))}>{say("you.download")}</Button><Button small onClick={() => setSure(true)}>{say("you.delete")}</Button></div>
          : <div role="alert"><p className={css.stop}>{say(signed ? "account.delete.sure" : "you.delete.sure")}</p><div className={css.do}><Button small main onClick={() => setSure(false)}>{say("you.delete.no")}</Button><Button small onClick={() => void deleteAll().then(() => router.push("/"), (e) => setNote(e instanceof Refused ? (e.why === "out" ? "account.ended" : "account.away") : "you.failed"))}>{say("you.delete.yes")}</Button></div></div>}
      </> },
    ] : []),
  ].filter((l) => !example || (l.id !== "account" && l.id !== "data" && l.id !== "notify"));

  return (
    <div className={css.page}>
      <Hands stage={stage} className={css.turn} />
      <main id="words" ref={column} className={css.column}>
        <Header className={css.header} to="/home" back="/home" />
        {danger.found ? <section className={form.ask}><Help found={danger.found} onBack={danger.close} /></section> : <section className={css.all}>
          {p ? <h1>{p.name || say("you.title")}</h1> : <Unopened failed={taal.failed} />}
          {p && <p className={css.said} role="status">{say(note ?? (sent ? "account.you.text" : "you.text"))}</p>}
          {store && held && <MedicineNews store={store} putBack={(m) => tell((q) => ({ medicines: [...q.medicines.filter((x) => x.id !== m.id), m] }))} />}
          <ul className={css.rows}>{lines.map((l) => (
            <li key={l.id} id={`row-${l.id}`} data-open={open === l.id || undefined}>
              <button type="button" aria-expanded={open === l.id} onClick={() => flip(l.id)}><b>{l.name}</b><span>{l.value ?? value[l.id]}</span></button>
              {open === l.id && <div className={css.inside}>{l.inside()}</div>}
            </li>
          ))}</ul>
          {p && !ready && <div className={css.do}><ButtonLink main href="/setup">{say("home.setup")}</ButtonLink></div>}
          {p && <footer className={css.foot}><p>{say("you.note")}</p><ButtonLink small href="/doctor">{say("progress.doctor")}</ButtonLink><ButtonLink small href="/credits">{say("you.credits")}</ButtonLink><nav><PlainLinks /></nav></footer>}
        </section>}
      </main>
    </div>
  );
}

/** A file for the phone's own calendar. It rings with Taal closed, and names no medicine. */
function Reminders({ profile, plan }: { profile: Profile; plan: Parameters<typeof calendar>[0]["plan"] }) {
  const { say } = useWords(), [empty, setEmpty] = useState(false), minutes = profile.setup.minutes ?? 20;
  const make = () => {
    const made = new Date(), file = calendar({ from: dayOf(made, zoneHere()), medicines: profile.medicines, plan, minutes, link: `${location.origin}/home`, made, words: { medicine: say("remind.medicine"), workout: say("remind.workout", { n: minutes }) } });
    setEmpty(!file); if (file) giveFile("taal.ics", "text/calendar;charset=utf-8", file);
  };
  return <><p>{say("you.remind.text")}</p><div className={css.do}><Button small main onClick={make}>{say("you.remind.do")}</Button></div><small role="status">{say(empty ? "you.remind.nothing" : "you.remind.again")}</small></>;
}
