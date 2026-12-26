import type { Say, WordKey } from "../shell/words";
import { hours } from "../home/real";
import { there } from "../week/words";
import type { Ladder, Measured } from "./past";
import { Squares } from "./Readings";
import css from "./doctor.module.css";

/** What is on the page, before it is put into any language. */
export interface Paper {
  name?: string; born?: number; made: string; agreed: boolean; waiting: number; keptWeight: boolean; sets: number;
  /** A line of the health questions, or something they named: an illness, a part of the body, an allergy, or their own words. */
  told: ({ key: WordKey } | { is: string; as?: "allergy" | "care"; side?: string })[];
  medicines: { id: string; name: string; times: string[]; food: "any" | "before" | "with" | "after"; taken: number; missed: number }[];
  readings: { kind: Measured; all: { day: string; value: string; when?: "fasting" | "before_food" | "after_food" }[]; drawn: Ladder | null }[];
  slept: { nights: number; hours: number } | null;
  pain: { day: string; part: string; side?: string }[];
}
/** Never translated, and never changed. */
const UNITS: Record<Measured, string> = { pressure: "mmHg", sugar: "mg/dL", weight: "kg" };
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** The word we have for an illness or a part of the body. Without one it is what the person wrote. */
export const known = (id: string): WordKey | undefined => [`setup.more.${id}`, `body.${id}`].find(there) as WordKey | undefined;
export const plain = (id: string) => upper(id.replaceAll("_", " "));
/** The lines that only the person has words for. */
export const ownLines = (p: Paper) => [...new Set([...p.told.flatMap((t) => ("is" in t && !known(t.is) ? [plain(t.is)] : [])), ...p.pain.flatMap((h) => (known(h.part) ? [] : [plain(h.part)]))])];

/**
 * One sheet of A4: what the person told, in the order a doctor uses it, and no conclusions.
 * `own` has the person's words in the language of the page. What they wrote themselves always stands beside it, and stands alone when there is no translation.
 */
export function DoctorPaper({ of: p, say, date, language, own }: { of: Paper; say: Say; date: (day: string, long?: boolean) => string; language: string; own?: Record<string, string> }) {
  const part = (id: string) => { const key = known(id); return key ? say(key) : (own?.[plain(id)] ?? plain(id)); };
  const spot = ({ part: id, side }: Paper["pain"][number]) => upper(side === "left" || side === "right" || side === "both" ? say(`pain.named.${side}`, { part: side === "both" ? upper(part(id)) : part(id).toLowerCase() }) : part(id));
  // An allergy is said to be one: "peanuts" alone, under health, would say nothing to a doctor.
  const toldLine = (t: Paper["told"][number]) => {
    if ("key" in t) return say(t.key);
    const was = plain(t.is), now = !known(t.is) && own?.[was];
    return <>{t.as === "allergy" ? say("doctor.allergy", { words: part(t.is) }) : t.as === "care" ? say("doctor.care", { part: spot({ day: "", part: t.is, side: t.side }) }) : upper(part(t.is))}{now && now !== was && <small>{say("doctor.written", { words: was })}</small>}</>;
  };
  const none = <p>{say("doctor.nothing")}</p>;
  return <>
    <h1>{p.name ? `${p.name}${p.born ? `, ${p.born}` : ""}` : say("doctor.title")}</h1>
    <p>{say("doctor.made", { day: date(p.made, true), name: p.name ?? say("doctor.me") })}</p>
    <div className={css.parts}>
      <section><h2>{say("doctor.told")}</h2>{p.told.length ? <ul>{p.told.map((t) => <li key={"key" in t ? t.key : `${t.as}${t.is}${t.side}`}>{toldLine(t)}</li>)}{p.agreed && <li>{say("setup.more.agreed")}</li>}</ul> : none}</section>
      <section><h2>{say("doctor.medicines")}</h2>{p.medicines.length ? <ul>{p.medicines.map((m) => <li key={m.id}><b>{m.name}</b> {[m.times.join(", "), m.food !== "any" && say(`setup.medicines.food.${m.food}`)].filter(Boolean).join(", ")}{m.taken + m.missed > 0 && <small>{say("doctor.doses", { taken: m.taken, missed: m.missed })}</small>}</li>)}</ul> : none}</section>
      <section className={css.wide}><h2>{say("doctor.readings")}</h2>
        {p.readings.length ? <div className={css.kinds}>{p.readings.map(({ kind, all, drawn }) => (
          <div key={kind}>
            <h3>{say(`progress.${kind}`)}, {UNITS[kind]}</h3>
            {drawn && <div className={css.drawn} aria-hidden="true"><Squares of={drawn} language={language} /><small>{say("doctor.drawn")}</small></div>}
            <ul className={css.list} data-short={kind !== "sugar" || undefined}>{all.map((r, n) => <li key={n}><span>{date(r.day)}</span> <span>{r.value}{r.when && `, ${say(`progress.sugar.${r.when}`)}`}</span></li>)}</ul>
          </div>))}</div> : none}
        {p.waiting > 0 && <p>{say("doctor.waiting", { n: p.waiting })}</p>}{p.keptWeight && <p>{say("progress.weight.kept")}</p>}
      </section>
      {p.pain.length > 0 && <section><h2>{say("doctor.pain")}</h2><ul className={css.list}>{p.pain.map((h, n) => <li key={n}><span>{date(h.day)}</span> <span>{spot(h)}</span></li>)}</ul></section>}
      <section>{p.slept && <><h2>{say("doctor.sleep")}</h2><p>{say("doctor.sleep.text", { n: p.slept.nights, time: hours(p.slept.hours, say) })}</p></>}<h2>{say("doctor.moves")}</h2><p>{say("doctor.moves.text", { n: p.sets })}</p></section>
    </div>
  </>;
}
