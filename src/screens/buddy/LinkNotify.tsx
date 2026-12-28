"use client";
import { useEffect } from "react";
import { freshenLink } from "@/device/push";
import { SWITCHES } from "@/switches";
import table from "../../../content/words/new/notify.json";
import { useMore } from "../shell/more";
import { NotifySwitches } from "./NotifySwitches";
import css from "./buddy.module.css";

/** Notifications for somebody who only has a link: a nudge back, and three quiet days if they may be told. */
export function LinkNotify({ token }: { token: string | null }) {
  const { say } = useMore(table);
  useEffect(() => { if (token) void freshenLink(token); }, [token]);
  if (!SWITCHES.push || !token) return null;
  return <section className={css.notify}><h2>{say("notify.row")}</h2><NotifySwitches side={{ token }} offer={() => ["nudge", "quiet"]} /></section>;
}
