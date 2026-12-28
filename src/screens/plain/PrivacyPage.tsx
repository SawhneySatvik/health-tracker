"use client";
import table from "../../../content/words/new/privacy.json";
import { SWITCHES } from "@/switches";
import { ButtonLink } from "../parts";
import { useMore } from "../shell/more";
import { Part, Plain } from "./Plain";
import { ISSUES, privacyParts, SARVAM_POLICY, ways } from "./pages";
import css from "./plain.module.css";

const PLACES = ["device", "sarvam", "account"] as const, MARKS = ["kept", "sent", "part", "never"] as const;
/** /privacy: what stays on the device, what goes to Sarvam, what an account keeps, and how to take or delete all of it. */
export function PrivacyPage() {
  const { say } = useMore(table), after = {
    "privacy.sarvam": <p><a href={SARVAM_POLICY} rel="noreferrer">{say("privacy.sarvam.link")}</a></p>,
    "privacy.yours": <div className={css.do}><ButtonLink small main href="/you#data">{say("privacy.yours.go")}</ButtonLink></div>,
    "privacy.ask": <p><a href={ISSUES} rel="noreferrer">{say("privacy.ask.go")}</a></p>,
  } as Record<string, React.ReactNode>;
  return (
    <Plain here="/privacy" place="temple" title={say("privacy.title")} lead={say("privacy.lead")}>
      <table className={css.way}>
        <thead><tr><td />{PLACES.map((p) => <th key={p} scope="col">{p === "sarvam" ? "Sarvam" : say(`privacy.way.${p}`)}</th>)}</tr></thead>
        <tbody>{ways(SWITCHES).map((w) => <tr key={w.row}><th scope="row">{say(w.row)}</th>{PLACES.map((p) => <td key={p}><i className={css.mark} data-is={w[p]} aria-hidden="true" /><span className="unseen">{say(`privacy.is.${w[p]}`)}</span></td>)}</tr>)}</tbody>
      </table>
      <div className={css.legend} aria-hidden="true">{MARKS.map((m) => <span key={m}><i className={css.mark} data-is={m} />{say(`privacy.is.${m}`)}</span>)}</div>
      <small className={css.fine}>{say("privacy.way.note")}</small>
      {privacyParts(SWITCHES).map((s) => <Part key={s.title} id={s.title.split(".")[1]} title={say(s.title)} lines={s.lines.map((l) => say(l))}>{after[s.title]}</Part>)}
    </Plain>
  );
}
