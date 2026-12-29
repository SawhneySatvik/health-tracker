"use client";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { NAME_MOST, plainName } from "@/buddy/name";
import type { Why, With } from "@/buddy/shapes";
import { quietHere, useQuiet } from "@/device/hold";
import { SWITCHES } from "@/switches";
import table from "../../../content/words/new/buddy.json";
import { Button, ButtonLink } from "../parts";
import form from "../setup/setup.module.css";
import { LANGUAGES, webName, type LanguageId } from "../shell/languages";
import { useMore } from "../shell/more";
import { chooseLanguage, useWords } from "../shell/words";
import { Asking } from "./Asking";
import { Frame, Waiting } from "./Frame";
import type { Found } from "./Help";
import { MoveTogether } from "./MoveTogether";
import { neverSees, tickedIn } from "./never";
import { Nudges } from "./Nudges";
import { saidOf as told, useSaid, type Said } from "./said";
import { Seen } from "./Seen";
import { Stop } from "./Stop";
import { cameNew, useOwnTaal, useWith } from "./useWith";
import css from "./buddy.module.css";

/** Comes only after a yes, so that the first page stays small. */
const LinkNotify = dynamic(() => import("./LinkNotify").then((m) => m.LinkNotify), { ssr: false });
/** The danger list comes with the answer they give, for the same reason. */
const load = () => import("./Help"), help = () => (SWITCHES.flows ? load().catch(load) : load()), Help = dynamic(() => help().then((m) => m.Help), { ssr: false });
const saidOf = (why: Why | null): Said | null => (why === "nothing" || why === "answered" ? null : told(why));
/** One lost answer on a weak signal isn't their trouble: a yes is asked once more by itself. The phone brings the same key again, so it can't count twice. */
const twice = async (go: () => Promise<Why | null>) => { const why = await go(); if (why !== "away" || !SWITCHES.flows) return why; await new Promise((ok) => setTimeout(ok, 900)); return go(); };

/** A piece of the code that came broken stays broken until the page is loaded anew, however often somebody taps. So the page does that itself, with signal and at most once a minute. The invitation is kept on the phone and is there again. */
const anew = () => { try { const key = "taal.with.again"; if (!navigator.onLine || Date.now() - Number(sessionStorage.getItem(key) ?? 0) < 60_000) return; sessionStorage.setItem(key, String(Date.now())); location.reload(); } catch { /* without a place to count it, never again and again */ } };

/** For a friend who got a link. They may never have heard of Taal, have no account, and hold an old phone. */
export function WithPage() {
  const { say, language } = useMore(table), { say: word } = useWords(), { link, token, look, yes, nudge, stop, taken } = useWith(language), { at, asked, on } = link, hush = useQuiet(), router = useRouter(), words = useSaid(), Ask = SWITCHES.flows ? Asking : Invitation;
  const [busy, setBusy] = useState(false), [note, setNote] = useState<Said | null>(null), [sure, setSure] = useState(false), [found, setFound] = useState<Found | null>(null);
  const act = async (what: () => Promise<Why | null>) => { if (busy) return false; setBusy(true); setNote(null); const why = await what(); setNote(saidOf(why)); setBusy(false); return !why; };
  /** A name can say "I want to die". So all that was typed is looked at here first, and such a name goes nowhere. Without the list, nothing goes either. */
  const named = (typed: string, send: (name: string) => Promise<Why | null>) => act(async () => { const h = await help().catch(() => null); if (!h) { if (SWITCHES.flows && note === "away") anew(); return "away"; } const danger = h.dangerIn(typed); if (danger) { setFound(danger); quietHere(); void import("@/device/danger").then((d) => d.markIfHere(danger.sign)).catch(() => { /* the quiet above holds */ }); return null; } return send(plainName(typed)); });
  // the list for the check of the name is there before anybody types, and before the rest of the code comes
  const waits = SWITCHES.flows && Boolean(asked);
  useEffect(() => { if (waits) void help().catch(anew); }, [waits]);
  useEffect(() => { document.title = asked ? say("with.asks", { name: asked.from }) : on ? on.them.name : say("with.head"); }, [asked, on, say]);
  const what = <ButtonLink href="/">{say("with.taal")}</ButtonLink>, plain = (head: string, text: string, go: ReactNode) => <><h1 tabIndex={-1}>{head}</h1><p>{text}</p><div className={css.do}>{go}</div></>;
  return (
    <Frame place="bank" at={found ? "help" : at} home="/" beside={<Tongue language={language} />}>
      {found ? <Help found={found} onBack={() => setFound(null)} />
        : at === "wait" ? <Waiting words={word("home.loading")} />
        : at === "over" ? plain(say("with.over"), say("with.over.text"), what)
        : at === "said_no" ? plain(say("with.said_no"), say("with.said_no.text"), what)
        : at === "own" ? plain(say("buddy.why.own"), say("with.own.text"), <ButtonLink main href="/buddy">{say("buddy.account")}</ButtonLink>)
        : at === "often" ? plain(say("with.often"), say("with.often.text"), <Button main onClick={() => void look()}>{word("state.try_again")}</Button>)
        : at === "away" ? plain(say("buddy.away"), say("buddy.away.text"), <Button main onClick={() => void look()}>{word("state.try_again")}</Button>)
        : at === "closed" ? plain(say("buddy.closed"), say("buddy.closed.text"), what)
        : asked ? <Ask asked={asked} busy={busy} note={note} onYes={(name) => void named(name, (plain) => twice(() => yes(plain)))} onNo={() => void act(stop)} onTake={(name) => void named(name, async (plain) => { const t = token(); if (!t) return "nothing"; const why = await take(t, plain); if (!why) { taken(); router.push("/buddy"); } else if (why === "nothing" || why === "answered") void look(); return why; })} />
        : on ? <>
          {link.old && <p className={css.old} role="status">{say("buddy.old")}</p>}
          <Seen page shown={on.them} />
          <Nudges name={on.them.name} them={on.them} came={on.nudges.map((n) => ({ ...n, seen: n.seen && !cameNew(n.id) }))} can={on.can} left={on.left} hush={hush} onSend={(n) => act(() => nudge(n))} />
          {!hush && <MoveTogether />}
          <p className={css.note} role="status">{note && words(note)}</p>
          <LinkNotify token={token()} />
          <p className={css.never}>{SWITCHES.close ? `${say("with.chose.only", { name: on.them.name })} ${neverSees("with", tickedIn(on.them), language)}` : say("with.chose", { name: on.them.name })}</p>
          <Stop sure={sure} busy={busy} onAsk={setSure} onStop={() => void act(stop)} />
        </>
        : at === "used" ? plain(say("with.used"), say("with.used.text"), what)
        : plain(say("with.dead"), say("with.dead.text"), what)}
    </Frame>
  );
}

/** With their own account. Everything Taal keeps on a device is loaded only now. */
async function take(token: string, typed: string): Promise<Why | null> {
  try { const [{ takeWith }, { openTaal }] = await Promise.all([import("@/device/buddy"), import("@/device/taal")]); return await takeWith(token, typed || plainName(((await openTaal()).profile().name ?? "").split(" ")[0])); } catch { return "away"; }
}

/** Who asks, what a yes shows and never shows, and a no that costs nothing. */
function Invitation({ asked, busy, note, onYes, onNo, onTake }: { asked: Extract<With, { state: "asked" }>; busy: boolean; note: Said | null; onYes: (name: string) => void; onNo: () => void; onTake: (name: string) => void }) {
  const { say, language } = useMore(table), words = useSaid(), [name, setName] = useState(asked.you ?? ""), own = useOwnTaal(true);
  return (
    <>
      <h1 tabIndex={-1}>{say("with.asks", { name: asked.from })}</h1>
      <p>{say("with.asks.text")}</p>
      <h2>{say("with.see")}</h2>
      <ul className={css.sees}><li>{say("with.see.always")}</li>{asked.shows.map((s) => <li key={s}>{say(`with.see.${s}`)}</li>)}{asked.quiet_ok && <li>{say("with.see.quiet")}</li>}</ul>
      <p className={css.never}>{neverSees("with", asked.shows, language)}{SWITCHES.close && ` ${say("with.more", { name: asked.from })}`}</p>
      <form onSubmit={(e) => { e.preventDefault(); onYes(name.trim()); }}>
        <label className={form.field}><span>{say("with.name")}</span><input value={name} maxLength={NAME_MOST} autoComplete="given-name" onChange={(e) => setName(e.target.value)} /></label>
        {note && <p className={css.why} role="alert">{words(note)}</p>}
        <div className={css.do}><Button main type="submit" aria-disabled={busy}>{say("with.yes")}</Button><Button aria-disabled={busy} onClick={onNo}>{say("with.no")}</Button></div>
        {own && <div className={css.own}><p>{say("with.take.text", { name: asked.from })}</p><Button aria-disabled={busy} onClick={() => onTake(name.trim())}>{say("with.take")}</Button></div>}
      </form>
    </>
  );
}

/** The phone's own list: it is the easiest one to use for somebody who doesn't know this page. */
function Tongue({ language }: { language: LanguageId }) {
  const { say } = useWords();
  return <select className={css.tongue} aria-label={say("app.language")} value={language} onChange={(e) => void chooseLanguage(e.target.value as LanguageId)}>{LANGUAGES.filter((l) => l.ready).map((l) => <option key={l.id} value={l.id} lang={webName(l.id)}>{l.name}</option>)}</select>;
}
