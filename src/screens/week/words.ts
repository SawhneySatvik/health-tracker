// A plan holds codes. This turns them into words, in the language on screen.
import type { Card } from "@taal/cards";
import { minutesFor, readDose, type Item } from "@taal/rules";
import type { KeptIdea } from "@taal/store";
import en from "../../../content/words/en.json";
import { cardName } from "../shell/cardName";
import type { Say, WordKey } from "../shell/words";

/** One line of a plan, fresh from the rules or back from the device. */
export interface Planned { day: string; slot: string; kind: string; what: string; why: readonly string[] }
export const there = (key: string): key is WordKey => key in en;
const plain = (id: string) => id.replaceAll("_", " ");
/** An illness or a part of the body, as setup calls it. An allergy or anything else stays in the person's own words. */
export const bodyName = (id: string, say: Say) => { const key = [`setup.more.${id}`, `body.${id}`].find(there), words = key ? say(key as WordKey) : plain(id); return words.charAt(0).toUpperCase() + words.slice(1); };
export { cardName };
export type SmallWords = Readonly<Record<string, string>>;

/** What one thing in the plan is called, and how much of it there is. */
export function wordsOf(i: Pick<Planned, "kind" | "what">, cards: readonly Card[], say: Say, small: SmallWords = {}): { name: string; much: string } {
  if (i.kind === "walk") return { name: say("plan.walk", { n: i.what.split(" ")[1] ?? "10" }), much: "" };
  if (i.kind === "rest") return { name: say("plan.rest"), much: "" };
  if (i.kind === "meal") return { name: small[i.what] ?? plain(i.what), much: "" };
  const d = readDose(i.what), card = d && cards.find((c) => c.id === d.id);
  if (!d) return { name: plain(i.what), much: "" };
  // A long sit is told as a whole, both sides together.
  const whole = (d.seconds ?? 0) * (card?.sides === "one_then_other" ? 2 : 1), long = whole >= 60 && d.sets === 1, n = d.reps ?? (long ? whole : d.seconds) ?? 0;
  const much = long ? say("plan.minutes", { n: Math.round(n / 60) }) : d.seconds ? say("plan.seconds", { sets: d.sets, n }) : say("plan.sets", { sets: d.sets, n });
  return { name: card ? cardName(card) : plain(d.id), much: d.kg ? `${much}, ${say("plan.kg", { n: d.kg })}` : much };
}

/** A watch counts minutes: 4 hours 40 are said as 4.7, not as 4.67. */
const tenth = (hours: string) => String(Math.round(Number(hours) * 10) / 10);
/** One reason, as a sentence. A code we have no words for says nothing rather than showing the code. */
export function whyWords(code: string, say: Say): string {
  const [id, value = ""] = code.split(":"), part = [`body.${value}`, `muscle.${value}`].find(there);
  if (id === "goal") { const key = `why.goal.${value}`; return there(key) ? say(key) : ""; }
  if (["caution", "not_today", "rest", "pain", "worked"].includes(id) && !part) return "";
  if (id === "mood" && value !== "low") return "";
  const key = `why.${id}`;
  return there(key) ? say(key, { n: id === "sleep" ? tenth(value) : value, part: part ? say(part) : value }) : "";
}
/** The rules know a day is too long, not for whom. */
export const withMinutes = (rule: string, minutes: number) => (rule === "minutes" ? `minutes:${minutes}` : rule);
/** A specialist's sentence, with the names put in: those the cards have, in the language on screen. One kept in another language gives way to its reason. */
export function ideaWords(i: Pick<KeptIdea, "words" | "change" | "why">, cards: readonly Card[], say: Say, language: string): string {
  // The specialists write in English or Hindi. Any other language has its own words for each reason.
  if (!["en", "hi"].includes(language) || /[\u0900-\u097f]/.test(i.words) !== (language === "hi")) return reasons(i.why, say).join(" ");
  const name = (id = "") => { const c = cards.find((x) => x.id === id); return c ? cardName(c, language) : plain(id); }, text = i.words.replace("[what]", name(i.change.what)).replace("[to]", name(i.change.to));
  return text.charAt(0).toUpperCase() + text.slice(1);
}
/** What became of an idea, and the rule that decided. */
export function outcomeWords(i: Pick<KeptIdea, "outcome" | "rule">, minutes: number, say: Say): string {
  const [id, value = ""] = (i.rule ?? "").split(":"), who = `home.${value}`, own = id === "against" && there(who) ? say("ideas.against", { who: say(who) }) : id === "you_asked" ? say("ideas.yours") : id === "already_done" ? say("ideas.already_done") : id && (whyWords(withMinutes(i.rule!, minutes), say) || say("ideas.no"));
  return [say(`ideas.${i.outcome}`), own].filter(Boolean).join(" ");
}
/** Why something can't be done, said to the person who just asked for it. */
export function noWords(code: string, say: Say): string {
  const [id, value = ""] = code.split(":"), part = [`body.${value}`, `muscle.${value}`].find(there);
  if (["caution", "not_today"].includes(id)) return part ? say("why.not_for_you", { part: say(part) }) : say("why.no");
  return whyWords(code, say) || say("why.no");
}
export const reasons = (codes: readonly string[], say: Say): string[] => [...new Set(codes.map((c) => whyWords(c, say)).filter(Boolean))];

/** What was changed, by comparing the week before and after. Said in full, so a wrong change is seen at once. */
export function changeWords(before: readonly Planned[], after: readonly Planned[], wish: { do: "add" | "remove" | "swap" | "shift" | "lighten"; day: string }, cards: readonly Card[], say: Say, dayName: (day: string) => string): string {
  const id = (i: Planned) => `${i.day} ${readDose(i.what)?.id ?? i.what}`, planned = (all: readonly Planned[]) => all.filter((i) => i.kind === "move" || i.kind === "breath"), a = planned(before), b = planned(after);
  const gone = a.filter((i) => !b.some((j) => id(j) === id(i))), come = b.filter((i) => !a.some((j) => id(j) === id(i))), less = a.filter((i) => i.day === wish.day && b.some((j) => id(j) === id(i) && j.what !== i.what));
  const names = (all: readonly Planned[]) => all.map((i) => wordsOf(i, cards, say).name).join(", "), changed = wish.do === "lighten" ? [...less, ...gone] : gone.length ? gone : come;
  return say(`talk.did.${wish.do}`, { what: names(changed), to: names(come), day: dayName(come[0]?.day ?? wish.day) });
}

/** A whole day in one line. */
export function dayLine(items: readonly Planned[], cards: readonly Card[], say: Say): string {
  const moves = items.filter((i) => i.kind === "move");
  if (moves.length) { const names = moves.slice(0, 2).map((i) => wordsOf(i, cards, say).name).join(", "); return moves.length > 2 ? `${names} ${say("plan.more", { n: moves.length - 2 })}` : names; }
  const other = items.find((i) => i.kind === "walk") ?? items.find((i) => i.kind === "rest") ?? items.find((i) => i.kind === "breath");
  return other ? wordsOf(other, cards, say).name : say("plan.nothing");
}
export const dayMinutes = (items: readonly Planned[], cards: readonly Card[]) => minutesFor(items.filter((i) => i.kind === "move") as Item[], [...cards]);
