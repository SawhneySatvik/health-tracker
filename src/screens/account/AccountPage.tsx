"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { again, clearHere, deleteAll, downloadAll, join, keepHere, sayYes, sendLast, signIn, signInWith, signOut, takeBack, useAccount } from "@/device/account";
import { giveFile } from "@/device/calendar";
import { useField } from "@/field";
import { SWITCHES } from "@/switches";
import changes from "../../../content/words/new/changes.json";
import { GoesToo } from "../lend/GoesToo";
import { Button, ButtonLink, Header } from "../parts";
import { useMore } from "../shell/more";
import { useWords, type WordKey } from "../shell/words";
import soon from "../soon/soon.module.css";
import { EmailForm, type How } from "./EmailForm";
import css from "./account.module.css";

/** What someone is asked to say yes to a second time, because it can't be undone or takes something away. */
type Sure = "not_mine" | "out" | "stop" | "drop" | "clear" | "delete";
const ASKED = [["account.ask.what", "account.ask.what.text"], ["account.ask.where", "account.ask.where.text"], ["account.ask.who", "account.ask.who.text"], ["account.ask.back", "account.ask.back.text"]] as const satisfies readonly (readonly [WordKey, WordKey])[];

/** Somebody came here on the way to their buddy, and goes back there when the account is ready. Kept for this tab only, because signing in with Google leaves the page. Nothing but this one word is taken from the address. */
const WAY = "taal.account.for", onWay = () => { try { return sessionStorage.getItem(WAY) === "buddy"; } catch { return false; } }, setWay = (on: boolean) => { try { if (on) sessionStorage.setItem(WAY, "buddy"); else sessionStorage.removeItem(WAY); } catch { /* then they end on this page, as before */ } };

/** What is said when an email address and a password didn't work. */
const NO: Record<string, WordKey> = { wrong: "account.wrong", taken: "account.taken", check: "account.check", often: "account.often" };

/** Signing in, the yes for health data, joining a device, and every way out of it again. One question at a time. */
export function AccountPage() {
  const field = useField(), { say } = useWords(), router = useRouter(), { stage, away, answer, owner, store } = useAccount(true), words = useRef<HTMLElement>(null), title = useRef<HTMLHeadingElement>(null);
  const [sure, setSure] = useState<Sure | null>(null), [busy, setBusy] = useState(false), [note, setNote] = useState<WordKey | null>(null), [ticked, setTicked] = useState(false), [asking, setAsking] = useState(false), [left, setLeft] = useState(0), [how, setHow] = useState<How | null>(null);
  useLayoutEffect(() => {
    if (!field) return;
    // no stranger stands behind the words about somebody's health data
    void field.go(SWITCHES.flows ? "shore" : "lake");
    field.keep(() => { const box = words.current!.getBoundingClientRect(); return field.tall ? box.top - 6 : box.right + 12; });
    return () => field.keep(null);
  }, [field]);
  // Google sends people back here, and `?again` says that it didn't work out. It is said once, and not again when the page is loaded once more.
  useEffect(() => { if (new URLSearchParams(location.search).has("again")) { setNote("account.again"); history.replaceState(null, "", "/account"); } }, []); // eslint-disable-line react-hooks/set-state-in-effect

  const [way, setOnWay] = useState(false), { say: also } = useMore(changes);
  useEffect(() => {
    if (!SWITCHES.flows) return;
    if (new URLSearchParams(location.search).get("for") === "buddy") { setWay(true); history.replaceState(null, "", "/account"); }
    setOnWay(onWay()); // eslint-disable-line react-hooks/set-state-in-effect
    // whoever goes somewhere else instead isn't sent there another time
    return () => { setTimeout(() => { if (location.pathname !== "/account") setWay(false); }, 1_000); };
  }, []);
  useEffect(() => { if (way && stage === "on") { setWay(false); router.replace("/buddy"); } }, [way, stage, router]);

  const shown = stage === "paused" && asking ? "ask" : stage, name = answer?.name ?? "", logs = answer?.logs ?? 0, { logs: ours = 0, medicines = 0 } = store?.holds() ?? {}, holds = { logs: ours, medicines }, few = !ours && !medicines, waiting = store?.notSent() ?? 0, who = store?.profile().name;
  const act = async (what: () => Promise<unknown>) => {
    setBusy(true); setNote(null);
    const ok = await what().then((r) => r !== false, () => false);
    setBusy(false); setSure(null); setTicked(false); setAsking(false); if (!ok) setNote("you.failed"); title.current?.focus();
  };
  const enter = async (as: How, email: string, password: string) => {
    setBusy(true); setNote(null);
    const why = await signInWith(as, email, password).catch(() => "away");
    setBusy(false); if (!why) { title.current?.focus(); return; }
    setNote(NO[why] ?? "account.away"); if (why === "taken") setHow("in");
  };
  const ask = (s: Sure) => { setNote(null); setSure(s); };
  // What waits is sent first, so that the question says how much would really be lost.
  const askOut = async () => { setBusy(true); const n = await sendLast().catch(() => waiting); setBusy(false); setLeft(n); ask("out"); };
  const copy = () => act(async () => { const f = await downloadAll(); giveFile(f.name, f.type, f.text); if (!f.whole) setTimeout(() => setNote("account.part")); });

  const formed = Boolean(answer?.email) && !sure && (shown === "out" || shown === "ended");
  const page = (h: string, inside: ReactNode) => (
    <div className={soon.page}>
      <Header to="/home" back="/you" />
      <main id="words" ref={words} className={css.main} key={`${shown} ${sure}`} aria-busy={busy}>
        <h1 ref={title} tabIndex={-1}>{h}</h1>
        {inside}
        {note && !formed && <p className={css.note} role="status">{say(note)}</p>}
      </main>
    </div>
  );
  /** The question before a big step. The safe answer is the big one, and the red is only for what can't be taken back. */
  const twice = (text: string, no: WordKey, yes: WordKey, go: () => Promise<unknown>, lost = true) => <div role="alert"><p className={lost ? css.stop : undefined}>{text}</p><div className={soon.do}><Button main disabled={busy} onClick={() => setSure(null)}>{say(no)}</Button><Button disabled={busy} onClick={() => void act(go)}>{say(yes)}</Button></div></div>;
  const more = (...all: ReactNode[]) => <div className={css.more}>{all}</div>, link = (key: WordKey, go: () => void) => <button key={key} type="button" disabled={busy} onClick={go}>{say(key)}</button>;
  const back = way && <p className={css.back}>{also("will.then")}</p>, as = <p className={css.as}>{say("account.as", { name })}</p>, home = <ButtonLink href="/home">{say("account.not_now")}</ButtonLink>, lent = <Link key="lent" href="/account/voice" prefetch={false}>{say("lend.title")}</Link>;

  /** Google's button, the form, or both, whichever are on. `usual`: what someone here most likely has. */
  const ways = (usual: How, beside: ReactNode) => { const as = how ?? usual, google = Boolean(answer?.google); return <>
    {google && <div className={soon.do}><Button main onClick={signIn}>{say("account.google")}</Button>{!answer?.email && beside}</div>}
    {answer?.email && <EmailForm how={as} set={(h) => { setNote(null); setHow(h); }} busy={busy} main={!google} send={(email, password) => void enter(as, email, password)} note={note && say(note)} beside={beside} />}
    {google && <p className={css.note}>{say("account.out.google")}</p>}
  </>; };

  if (away && (!shown || shown === "off" || shown === "out")) return page(say("account.away"), <><p>{say("account.away.text")}</p><div className={soon.do}><Button main disabled={busy} onClick={() => void act(again)}>{say("state.try_again")}</Button><ButtonLink href="/home">{say("account.without")}</ButtonLink></div></>);
  if (sure === "delete") return page(say("you.delete"), <><GoesToo />{twice(say("account.delete.sure"), "you.delete.no", "you.delete.yes", async () => { await deleteAll(); router.push("/"); })}</>);
  if (sure === "drop") return page(say("account.drop"), <><GoesToo />{twice(say("account.drop.sure"), "you.delete.no", "account.drop", keepHere)}</>);
  if (sure === "stop") return page(say("account.stop"), <><GoesToo />{twice(say("account.stop.sure"), "you.delete.no", "account.stop.yes", takeBack, false)}</>);
  if (sure === "out") return page(say("account.out.do"), twice(say(left ? "account.out.lost" : "account.out.sure", { n: left }), "account.stay", "account.out.do", signOut, left > 0));
  if (sure === "clear") return page(say("account.clear"), twice(stage === "other" ? say("account.other.sure", { n: waiting }) : say(stage === "ended" && !waiting ? "account.out.sure" : "account.clear.sure"), "you.delete.no", "account.clear", clearHere));
  if (sure === "not_mine") return page(say("account.clear"), twice(few ? say("account.clear.sure") : say("account.join.sure", holds), "you.delete.no", "account.clear", () => join(false)));

  switch (shown) {
    case "off": return page(say("account.off"), <><p>{say("account.off.text")}</p><div className={soon.do}><ButtonLink main href="/home">{say("account.without")}</ButtonLink></div></>);
    case "out": return page(say("account.out"), <>
      <p>{say("account.out.text")}</p>{back}
      {ways("new", <ButtonLink href="/home">{say("account.without")}</ButtonLink>)}
    </>);
    case "ask": return page(say("account.ask"), <>
      {as}{back}
      <dl className={css.what}>{ASKED.map(([what, text]) => <div key={what}><dt>{say(what)}</dt><dd>{say(text)}</dd></div>)}</dl>
      <label className={css.yes}><input type="checkbox" checked={ticked} onChange={(e) => setTicked(e.target.checked)} /><i aria-hidden="true" />{say("account.ask.yes")}</label>
      <div className={soon.do}><Button main disabled={!ticked || busy} onClick={() => void act(sayYes)}>{say("account.go")}</Button>{home}</div>
      {/* a device that was joined signs out from its own page, where it is asked what happens to its days */}
      {stage === "ask" && <>{logs > 0 && <p className={css.note}>{say("account.held")}</p>}{more(lent, link("account.out.do", () => void act(signOut)), link("account.drop", () => ask("drop")))}</>}
    </>);
    case "join": return page(say("account.join"), <>
      {as}{back}
      <p>{few ? say("account.join.only") : say("account.join.here", holds)} {who && say("account.join.named", { name: who })} {logs > 0 && say("account.join.there", { logs })}</p>
      <div className={soon.do}><Button main disabled={busy} onClick={() => void act(() => join(true))}>{say("account.join.yes")}</Button><Button disabled={busy} onClick={() => ask("not_mine")}>{say("account.join.no")}</Button></div>
      {more(<Link key="home" href="/home" prefetch={false}>{say("account.not_now")}</Link>, lent, link("account.out.do", () => void act(signOut)))}
    </>);
    case "on": return page(say("account.on"), <>
      {as}
      <p>{say("account.on.text")} <span role="status">{waiting ? say("account.waiting", { n: waiting }) : say("account.sent")}</span></p>
      <div className={soon.do}><ButtonLink main href="/home">{say("account.today")}</ButtonLink>{store!.news().length > 0 && <ButtonLink href="/you#medicines">{say("account.changed")}</ButtonLink>}<Button disabled={busy} onClick={() => void askOut()}>{say("account.out.do")}</Button></div>
      {more(lent, link("you.download", () => void copy()), link("account.stop", () => ask("stop")), link("you.delete", () => ask("delete")))}
    </>);
    case "paused": return page(say("account.paused"), <>
      {as}
      <p>{say("account.paused.text")}</p>
      <div className={soon.do}><Button main disabled={busy} onClick={() => setAsking(true)}>{say("account.paused.again")}</Button><Button disabled={busy} onClick={() => ask("drop")}>{say("account.drop")}</Button></div>
      {more(lent, link("you.download", () => void copy()), link("account.out.do", () => void askOut()), link("you.delete", () => ask("delete")))}
    </>);
    case "ended": return page(say("account.ended"), <>
      <p>{say("account.ended.text", { name: owner ?? "" })} {waiting > 0 && say("account.waiting", { n: waiting })}</p>
      {ways("in", <Button disabled={busy} onClick={() => ask("clear")}>{say("account.clear")}</Button>)}
    </>);
    case "gone": return page(say("account.gone"), <><p>{say("account.gone.text")}</p><div className={soon.do}><Button main disabled={busy} onClick={() => void act(keepHere)}>{say("account.gone.keep")}</Button><Button disabled={busy} onClick={() => ask("clear")}>{say("account.clear")}</Button></div></>);
    case "other": return page(say("account.other"), <><p>{say("account.other.text", { owner: owner ?? "?", name })}</p><div className={soon.do}><Button main disabled={busy} onClick={() => void act(signOut)}>{say("account.out.do")}</Button><Button disabled={busy} onClick={() => ask("clear")}>{say("account.clear")}</Button></div></>);
    default: return page(say(shown === "fetch" ? "account.fetch" : "account.wait"), null);
  }
}
