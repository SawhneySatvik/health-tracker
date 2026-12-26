"use client";
import { useEffect, useRef, useState } from "react";
import { LENGTH, type LendNumber } from "@/lend-turn";
import { Ears } from "@/voice/ears";
import { Button } from "../parts";
import type { Say, WordKey } from "../shell/words";
import { useAwake } from "../shell/useAwake";
import css from "./lend.module.css";

/** Reading it takes 10 to 15 seconds. Someone who reads slowly gets a little longer, because the number comes last, but less than our server takes. */
const LEAST = 10, MOST = LENGTH.most - 1;

/** The sentence to read, its number, and the recorder. It records only between two taps, and hands the sound over once. */
export function Reading({ number, speaker, say, onRead, onNames }: { number: LendNumber; speaker: string; say: Say; onRead: (samples: Float32Array) => void; onNames: () => void }) {
  const ears = useRef<Ears | null>(null), begun = useRef(0), [seconds, setSeconds] = useState<number | null>(null), [asking, setAsking] = useState(false), [note, setNote] = useState<WordKey | null>(null), meter = useRef<HTMLSpanElement>(null);
  useAwake(seconds !== null);
  useEffect(() => () => ears.current?.close(), []);
  const finish = () => { const e = ears.current; ears.current = null; setSeconds(null); e?.release(); e?.close(); };
  const start = async () => {
    ears.current?.close(); setNote(null); setAsking(true);
    const e = new Ears({
      start() {}, sure() {}, nothing() {}, end: onRead,
      level(loud) {
        meter.current?.style.setProperty("--loud", loud.toFixed(2)); if (!begun.current) return;
        const n = (performance.now() - begun.current) / 1000; setSeconds(Math.floor(n)); if (n >= MOST) finish();
      },
      state(s) { if (s === "refused") setNote("lend.mic"); else if (s === "missing") setNote("lend.mic.none"); else if (s === "off") { ears.current = null; setSeconds(null); } },
    });
    ears.current = e; begun.current = 0; const ok = await e.open(); setAsking(false);
    if (!ok || ears.current !== e) { e.close(); return; }
    begun.current = performance.now(); setSeconds(0); e.press();
  };
  const [before, after] = number.sentence.split([...number.number].join(" ")), on = seconds !== null, n = seconds ?? 0;
  return (
    <div className={css.reading}>
      <p className={css.who}>{say("lend.hand", { speaker })}</p>
      <blockquote className={css.sentence}>{before}<b>{[...number.number].join(" ")}</b>{after}</blockquote>
      <div className={css.number}><span aria-hidden="true">{[...number.number].map((d) => <i key={d}>{d}</i>)}</span><small>{say("lend.number")}</small></div>
      <div className={css.record} data-on={on || undefined}>
        {on ? <Button main disabled={n < LEAST} onClick={finish}>{say(n < LEAST ? "lend.longer" : "lend.done")}</Button> : <Button main disabled={asking} onClick={() => void start()}><u aria-hidden="true" />{say("lend.record")}</Button>}
        <span ref={meter} className={css.meter} aria-hidden="true">{Array.from({ length: LENGTH.most }, (_, i) => <i key={i} data-on={on && i <= n ? (i === n ? "now" : "done") : undefined} />)}</span>
      </div>
      {note ? <p className={css.note} role="alert">{say(note)}</p> : <p className={css.note}>{on ? say("lend.recording", { n }) : say("lend.quiet")}</p>}
      {/* it keeps its place, so that the sentence doesn't move under the eyes of whoever is reading */}
      <div className={css.more} data-gone={on || undefined}><button type="button" disabled={on} onClick={onNames}>{say("lend.names")}</button></div>
    </div>
  );
}
