"use client";
import near from "../../../content/words/new/notify.json";
import table from "../../../content/words/new/ring.json";
import { ButtonLink } from "../parts";
import { useMore } from "../shell/more";
import you from "../you/you.module.css";

/** The line on the page about you. Whether there are calls is asked only on their own page. */
export function useRingRow(): { name: string } { return { name: useMore(table).say("ring.title") }; }
export function RingRow() { const { say } = useMore(table), { say: go } = useMore(near); return <><p>{say("ring.text")}</p><div className={you.do}><ButtonLink small main href="/ring">{go("near.row.go")}</ButtonLink></div></>; }
