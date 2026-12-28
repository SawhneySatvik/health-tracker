"use client";
import { useAccount } from "@/device/account";
import { useBuddy } from "@/device/buddy";
import { useExample } from "@/device/example";
import buddy from "../../../content/words/new/buddy.json";
import table from "../../../content/words/new/notify.json";
import { ButtonLink } from "../parts";
import { useMore } from "../shell/more";
import you from "../you/you.module.css";

/** The row's name and one line about the two of you, for the page about you. */
export function useBuddyRow(): { name: string; value: string } {
  const { say } = useMore(table), { standing } = useBuddy(), pair = standing?.in ? standing.pair : null, name = pair?.other ?? say("near.someone");
  return { name: say("near.row"), value: !pair ? say("near.row.none") : pair.state === "asked" ? say("near.wait") : pair.them ? say(`near.${pair.them.today}`, { name }) : name };
}
/** What opens under it: what a buddy is, what it needs, and the way to their page. */
export function BuddyRow() {
  const { say } = useMore(table), { say: more } = useMore(buddy), { owner } = useAccount(), example = useExample();
  return <><p>{say("near.text")}</p>{!owner && !example && <p>{more("buddy.out")}</p>}<div className={you.do}><ButtonLink small main href="/buddy">{say("near.row.go")}</ButtonLink></div></>;
}
