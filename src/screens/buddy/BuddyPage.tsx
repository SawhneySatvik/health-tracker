"use client";
import { useEffect, useState, type ReactNode } from "react";
import { isClose, type Close, type Show } from "@/buddy/lists";
import { NAME_MOST, plainName, type Pair, type Why } from "@/buddy/shapes";
import { markDanger } from "@/device/danger";
import { changeBuddy, freshNudges, hushed, invite, linkNow, lookBuddy, newLink, nudgeBuddy, sawNudges, stopBuddy, useBuddy } from "@/device/buddy";
import { useMinute, useTaal } from "@/device/taal";
import table from "../../../content/words/new/buddy.json";
import changes from "../../../content/words/new/changes.json";
import { SWITCHES } from "@/switches";
import { Button, ButtonLink } from "../parts";
import form from "../setup/setup.module.css";
import { useMore } from "../shell/more";
import { useWords } from "../shell/words";
import { Choices, type Chosen } from "./Choices";
import { Closer } from "./Closer";
import { Flip } from "./Flip";
import { Frame, Waiting } from "./Frame";
import { dangerIn, Help, type Found } from "./Help";
import { MoveTogether } from "./MoveTogether";
import { neverSees } from "./never";
import { Nudges } from "./Nudges";
import { Preview } from "./Preview";
import { saidOf, useSaid, type Said } from "./said";
import { Seen } from "./Seen";
import { Stop } from "./Stop";
import { Theirs } from "./Theirs";
import css from "./buddy.module.css";


/** One person beside you: asking them, waiting for their yes, and then the two of you. */
export function BuddyPage() {
  const { standing, why } = useBuddy(true), [found, setFound] = useState<Found | null>(null), { say } = useMore(table), { say: word } = useWords();
  const pair = standing?.in ? standing.pair : null, out = why === "out" || (standing && !standing.in);
  const at = out ? "out" : why === "closed" ? "closed" : !standing ? (why ? "away" : "wait") : pair ? (pair.state === "on" ? "on" : "asked") : standing.in && !standing.agreed ? "no_yes" : "new";
  const plain = (key: "out" | "no_yes" | "closed" | "away", go: ReactNode) => <><h1 tabIndex={-1}>{say(`buddy.${key}`)}</h1><p>{say(`buddy.${key}.text`)}</p><div className={css.do}>{go}</div></>;
  const home = <ButtonLink href="/home">{word("account.today")}</ButtonLink>;
  return (
    <Frame place="reeds" at={found ? "help" : at} home="/home">
      {found ? <Help found={found} onBack={() => setFound(null)} />
        : at === "wait" ? <Waiting words={word("home.loading")} />
        : at === "out" || at === "no_yes" ? plain(at, <><ButtonLink main href={SWITCHES.flows ? "/account?for=buddy" : "/account"}>{say("buddy.account")}</ButtonLink>{home}</>)
        : at === "closed" ? plain("closed", home) : at === "away" ? plain("away", <><Button main onClick={() => void lookBuddy()}>{word("state.try_again")}</Button>{home}</>)
        : <>
          {why && <p className={css.old} role="status">{say("buddy.old")}</p>}
          {pair?.state === "on" ? <Together pair={pair} /> : pair ? <Asked pair={pair} /> : <Invite ended={Boolean(standing?.in && standing.ended)} onDanger={(f) => { setFound(f); void markDanger(f.sign); }} />}
        </>}
    </Frame>
  );
}

/** Two names, and what may be seen. Nothing goes anywhere until "Make the link" is tapped, and a name that says somebody is in danger never does: it opens the help. */
function Invite({ ended, onDanger }: { ended: boolean; onDanger: (found: Found) => void }) {
  const { say, language } = useMore(table), { say: more } = useMore(changes), { say: word } = useWords(), words = useSaid(), { profile } = useTaal(), [typed, setTyped] = useState<string | null>(null), [other, setOther] = useState(""), [chosen, setChosen] = useState<Chosen>({ shows: [], quiet_ok: false }), [busy, setBusy] = useState(false), [note, setNote] = useState<Said | null>(null);
  const me = typed ?? plainName((profile?.name ?? "").split(" ")[0]);
  const willSee = (typed: string) => { const name = plainName(typed); return name ? more("will.see", { name }) : more("will.see.any"); };
  /** Before anything is cut off what was typed. True when the help is on the screen now. */
  const danger = (...all: string[]) => { for (const t of all) { const found = dangerIn(t, profile?.medicines); if (found) { onDanger(found); return true; } } return false; };
  const make = async () => { if (busy || danger(me, other)) return; if (!/\p{L}/u.test(me)) { setNote("name"); document.getElementById("me")?.focus(); return; } setBusy(true); setNote(null); setNote(saidOf(await invite({ me, other, ...chosen, shows: chosen.shows.filter((s): s is Exclude<Show, Close> => !isClose(s)) }))); setBusy(false); };
  return (
    <>
      <h1 tabIndex={-1}>{say("buddy.title")}</h1>
      <p>{say(ended ? "buddy.ended" : "buddy.text")}</p>
      <form onSubmit={(e) => { e.preventDefault(); void make(); }}>
        <div className={css.names}>
          <label className={form.field}><span>{say("buddy.me")}</span><input id="me" value={me} maxLength={NAME_MOST} autoComplete="given-name" aria-invalid={note === "name" || undefined} onChange={(e) => { setTyped(e.target.value); setNote(null); }} onBlur={() => { if (!danger(me)) setTyped(plainName(me)); }} /></label>
          <label className={form.field}><span>{say("buddy.other")}</span><input value={other} maxLength={NAME_MOST} autoComplete="off" onChange={(e) => setOther(e.target.value)} onBlur={() => { if (!danger(other)) setOther(plainName(other)); }} /></label>
        </div>
        <h2>{say("buddy.choose")}</h2>
        <p className={css.always}>{say("show.always")}</p>
        <Choices chosen={chosen} never={!SWITCHES.flows} onChange={(c) => setChosen({ ...chosen, ...c })} />
        {SWITCHES.flows && <Theirs title={willSee(other)} note={more("will.real")} never={neverSees("show", chosen.shows, language)}><Preview name={plainName(me) || say("buddy.me")} shows={chosen.shows} /></Theirs>}
        {note && <p className={css.why} role="alert">{words(note)}</p>}
        <div className={css.do}><Button main type="submit" aria-disabled={busy}>{say("buddy.make")}</Button>{SWITCHES.flows && <ButtonLink href="/home">{word("account.not_now")}</ButtonLink>}</div>
      </form>
    </>
  );
}

/** Nobody has said yes yet. The link stays on this device until then, so that it can be sent once more. */
function Asked({ pair }: { pair: Pair }) {
  const { say, language } = useMore(table), { say: more } = useMore(changes), words = useSaid(), [note, setNote] = useState<"buddy.copied" | "buddy.new.done" | null>(null), [no, setNo] = useState<Said | null>(null), [busy, setBusy] = useState(false), link = linkNow(), text = say("buddy.message", { me: pair.me });
  const act = async (what: () => Promise<Why | null>, done: typeof note) => { if (busy) return; setBusy(true); setNote(null); setNo(null); const why = await what(); setNo(saidOf(why)); if (!why) setNote(done); setBusy(false); };
  const share = () => { setNote(null); void navigator.share({ text, url: link! }).catch(() => { /* they closed the sheet, or it isn't there. The other two ways stand beside it */ }); };
  const copy = () => { setNo(null); void navigator.clipboard.writeText(`${text}\n${link}`).then(() => setNote("buddy.copied"), () => setNo(SWITCHES.flows ? "copy" : "failed")); };
  const can = typeof navigator !== "undefined" && "share" in navigator;
  return (
    <>
      <h1 tabIndex={-1}>{pair.other ? say("buddy.wait", { name: pair.other }) : say("buddy.wait.any")}</h1>
      <p>{say(link ? "buddy.wait.text" : "buddy.lost")}</p>
      {link ? <div className={css.do}>
        {can && <Button main onClick={share}>{say("buddy.send")}</Button>}
        <a className={css.way} href={`https://wa.me/?text=${encodeURIComponent(`${text}\n${link}`)}`} target="_blank" rel="noopener noreferrer">{say("buddy.whatsapp")}</a>
        <Button main={!can} onClick={copy}>{say("buddy.copy")}</Button>
      </div> : <div className={css.do}><Button main aria-disabled={busy} onClick={() => void act(newLink, "buddy.new.done")}>{say("buddy.new")}</Button></div>}
      <p className={css.note} role="status">{note && say(note)}{no && words(no)}</p>
      <div className={css.small}>{link && <button type="button" aria-disabled={busy} onClick={() => void act(newLink, "buddy.new.done")}>{say("buddy.new")}</button>}<button type="button" aria-disabled={busy} onClick={() => void act(stopBuddy, null)}>{say("buddy.back")}</button></div>
      {SWITCHES.flows && <>
        <Theirs title={pair.other ? more("will.see", { name: pair.other }) : more("will.see.any")} note={more("will.real")} never={neverSees("show", pair.mine.shows, language)}><Preview name={pair.me} shows={pair.mine.shows} /></Theirs>
        {link && <section className={css.theirs}><h2>{more("will.message")}</h2><blockquote className={css.screen}>{text}</blockquote></section>}
      </>}
    </>
  );
}

/** Theirs first, then a word to them, then what they see of you. */
function Together({ pair }: { pair: Pair }) {
  const { say } = useMore(table), words = useSaid(), { profile } = useTaal(), hush = hushed(profile, useMinute()), name = pair.other ?? say("buddy.someone"), { mine, them, seen_as } = pair;
  const [busy, setBusy] = useState(false), [note, setNote] = useState<Said | null>(null), [open, setOpen] = useState(false), [sure, setSure] = useState(false), [phone, setPhone] = useState(false), fresh = freshNudges(pair);
  const act = async (what: () => Promise<Why | null>) => { if (busy) return false; setBusy(true); setNote(null); const why = await what(); setNote(saidOf(why)); setBusy(false); return !why; };
  /** Only the one thing that was tapped is said, and one of the four with the yes it is for. What is on afterwards is what our server says. */
  const tick = (show: Show, on: boolean) => void act(() => changeBuddy({ tick: { show, on }, ...(on && isClose(show) && { yes: pair.until }) }));
  // Only what was really in front of someone counts as seen
  const unseen = hush ? "" : pair.nudges.filter((n) => !n.seen).map((n) => n.id).join();
  useEffect(() => { if (unseen && document.visibilityState === "visible") void sawNudges(unseen.split(",")); }, [unseen]);
  return (
    <>
      {them ? <Seen page shown={them} /> : <><h1 tabIndex={-1}>{say("buddy.here", { name })}</h1><p>{say("buddy.only", { name })}</p></>}
      <Nudges name={name} them={them} came={pair.nudges.map((n) => ({ ...n, seen: n.seen && !fresh.includes(n) }))} can={pair.can} left={pair.left} hush={hush} onSend={(what) => act(() => nudgeBuddy(what))} />
      {!hush && <MoveTogether me />}
      <section className={css.mine}>
        <h2>{say("buddy.sees", { name })}</h2>
        {seen_as ? <Seen shown={seen_as} /> : <p>{say("buddy.sees.none")}</p>}
        <div className={css.small}><button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>{say("buddy.change")}</button></div>
        {open && <div className={css.open}>
          {/* whoever took a link may show nothing at all. Whoever sent one always shows today */}
          {pair.side === "buddy" && <ul className={css.flips}><Flip busy={busy} on={mine.shares} name={say("buddy.mine")} text={say("buddy.mine.text")} onFlip={(shares) => void act(() => changeBuddy({ shares }))} /></ul>}
          {mine.shares && <Choices busy={busy} chosen={mine} onChange={(c) => void act(() => changeBuddy(c))} onTick={SWITCHES.close ? tick : undefined}>{SWITCHES.close && <Closer key={pair.until} name={name} shows={mine.shows} busy={busy} look={() => act(lookBuddy)} onTick={tick} />}</Choices>}
        </div>}
        <p className={css.note} role="status">{note && words(note)}</p>
      </section>
      {/* their key is on one phone only. Somebody with an account of their own doesn't need this */}
      {pair.side === "person" && !pair.app && (phone ? <div className={css.stop} role="alert"><p>{say("buddy.phone.sure")}</p>{mine.shows.some(isClose) && <p>{say("close.again")}</p>}<div className={css.do}><Button main autoFocus onClick={() => setPhone(false)}>{say("buddy.stop.no")}</Button><Button aria-disabled={busy} onClick={() => void act(newLink)}>{say("buddy.new")}</Button></div></div>
        : <div className={css.small}><button type="button" onClick={() => setPhone(true)}>{say("buddy.phone", { name })}</button></div>)}
      <Stop sure={sure} busy={busy} onAsk={setSure} onStop={() => void act(stopBuddy)} />
    </>
  );
}
