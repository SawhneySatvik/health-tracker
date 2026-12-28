"use client";
import type { Language } from "@taal/cards";
import { fixed, help } from "@taal/rules";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useAmma } from "@/device/amma";
import { useExample } from "@/device/example";
import { SWITCHES } from "@/switches";
import flows from "../../../content/words/new/flows.json";
import amma from "../../../content/words/new/amma.json";
import manas from "../../../content/words/new/help.json";
import { useCalls } from "../amma/Calls";
import { orEnglish } from "../shell/languages";
import { useMore } from "../shell/more";
import { useWords } from "../shell/words";
import { Button } from "./Button";
import { Icon } from "./Icon";
import css from "./help.module.css";

/** Whom to call, one tap away on every page. `onOpen`: whatever moves or talks holds still first. */
export function Help({ onOpen, sign, className }: { onOpen?: () => void; /** On a phone only the sign, where the word has no room. Its name stays. */ sign?: boolean; className?: string }) {
  const { say } = useMore(flows), [open, setOpen] = useState(false), here = useRef<HTMLButtonElement>(null), [away, setAway] = useState(false);
  // On a long page it goes along in the corner, so that it is one tap away from everywhere.
  useEffect(() => { const w = new IntersectionObserver(([e]) => setAway(!e.isIntersecting && e.boundingClientRect.bottom <= 0)); w.observe(here.current!); return () => w.disconnect(); }, []);
  const go = () => { onOpen?.(); setOpen(true); };
  return (
    <>
      <button ref={here} type="button" className={[css.help, className].filter(Boolean).join(" ")} aria-haspopup="dialog" data-sign={sign || undefined} onClick={go}><Icon name="help" size={14} /><span>{say("flows.help")}</span></button>
      {away && <button type="button" className={css.along} aria-haspopup="dialog" aria-label={say("flows.help")} title={say("flows.help")} onClick={go}><Icon name="help" size={20} /></button>}
      {open && <Sheet onClose={() => setOpen(false)} />}
    </>
  );
}

/** Its name says nothing to somebody who hasn’t heard of it. */
const MANAS = "14416";
/** The numbers are the ones of the danger check, and so are their names. Nothing here needs a signal, and nothing is written down. */
function Sheet({ onClose }: { onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null), { say, language } = useMore(flows), { say: old } = useWords(), { say: whom } = useMore(amma), { say: more } = useMore(manas), own = useAmma(), example = useExample(), l = orEnglish(language) as Language;
  const calls = useCalls([...help("emergency", l, false).call, ...help("starving", l, false).call]);
  useEffect(() => { const d = box.current; if (d && !d.open) d.showModal(); }, []);
  const close = () => box.current?.close();
  return (
    <dialog ref={box} className={css.sheet} aria-labelledby="help-title" onClose={onClose} onClick={(e) => { if (e.target === box.current) close(); }}>
      <div>
        <h2 id="help-title">{fixed("wrong", l)}</h2>
        <ul>
          {calls.map(({ name, number, own: theirs }, n) => <li key={number}><a href={`tel:${number.replace(/[^\d+]/g, "")}`} data-main={n === 0 || undefined}><Icon name="call" size={18} />{theirs ? <b data-name="">{name}</b> : <><b>{number}</b><span>{name}{number === MANAS && <small>{more("help.manas")}</small>}</span></>}</a></li>)}
        </ul>
        <p>{say("flows.help.text")}</p>
        <div className={css.more}>
          <Link href="/pain" prefetch={false} onClick={close}>{old("home.go.point")}</Link>
          {SWITCHES.amma && !example && !own && <Link href="/you#amma" prefetch={false} onClick={close}>{whom("amma.row")}</Link>}
        </div>
        <Button onClick={close}>{say("flows.close")}</Button>
      </div>
    </dialog>
  );
}
