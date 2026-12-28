"use client";
import Link from "next/link";
import front from "../../../content/words/new/front.json";
import { useMore } from "../shell/more";
import { useWords } from "../shell/words";
import css from "./example.module.css";

/** Nobody has asked the visitor how they are, so the example's lessons are for watching. The way to a real one is beside it. */
export function WatchOnly() { const { say } = useMore(front), { say: own } = useWords(); return <p className={css.watch}>{say("example.watch")} <Link href="/try" prefetch={false}>{own("first.try")}</Link></p>; }
