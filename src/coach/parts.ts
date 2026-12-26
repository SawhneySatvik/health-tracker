// A workout is a list of parts. Each is one movement, with its own sets, reps or seconds, and how much the coach says.
import type { Card } from "@taal/cards";
import { rowOf } from "@taal/rules";

export type TalkLevel = "full" | "less" | "counts";
export type Felt = "easy" | "right" | "hard";
export interface Part { move: string; reps?: number; seconds?: number; sets: number; rest: number; kg?: number; talk: TalkLevel; /** Only to get warm. It isn't logged. */ warm?: boolean }
/** One set, as it was done. */
export interface SetDone { move: string; card_version: number; reps?: number; seconds?: number; kg?: number; side?: "left" | "right" }

const round = (card: Card) => (card.moments.length > 1 && /^(set_up|sit_tall|start|ready)/.test(card.moments[0].id) ? card.moments.slice(1) : card.moments);
/** A long moment is held. Anything shorter goes round and round until the time is up. */
const HELD = 8;
/** How the player should run it: so many times round, or one long hold. */
export function playOf(card: Card, part: Pick<Part, "reps" | "seconds">): { reps: number; hold?: { moment: string; seconds: number } } {
  if (!part.seconds) return { reps: Math.max(1, part.reps ?? 5) };
  const all = round(card), long = all.reduce((a, b) => (b.seconds > a.seconds ? b : a)), once = all.reduce((s, m) => s + m.seconds, 0);
  return card.group !== "breath" && long.seconds >= HELD ? { reps: 1, hold: { moment: long.id, seconds: part.seconds } } : { reps: Math.max(1, Math.round(part.seconds / once)) };
}
/** A run of poses, like Surya Namaskar: each one is named as it comes, and waits for its words. */
export const isFlow = (card: Card) => card.group === "yoga" && card.moments.length > 6;
/** Another movement in the place of this one, from its own starting amount. */
export function swapped(part: Part, to: string): Part {
  const row = rowOf(to);
  return { ...part, move: to, talk: "full", kg: undefined, reps: row?.seconds ? undefined : row?.reps?.[0] ?? part.reps ?? 5, seconds: row?.seconds?.[0] };
}

const FELT: [Felt, RegExp][] = [
  ["easy", /\b(easy|light|simple|aasaan|aasan|asaan|asan|halka)\b|आसान|हल्का/i], ["hard", /\b(hard|tough|heavy|difficult|mushkil|kathin|bhaari|bhari)\b|मुश्किल|कठिन|भारी/i],
  ["right", /\b(right|ok|okay|fine|good|theek|thik|sahi|accha|acha)\b|ठीक|सही|अच्छा/i],
];
/** What may stand beside the answer without saying anything more. */
const PLAIN = new Set(`it that this was is were felt feels feel a an the bit little very quite so really pretty too just for me today yes yeah ya oh um hmm one set all think i thought
  haan han ha ji thoda thodi zyada jyada bahut bohot kaafi kafi tha thi the hai laga lagi lag raha rahi mujhe ye yeh wo woh ekdum bilkul sa si
  हाँ हां जी थोड़ा थोड़ी ज़्यादा ज्यादा बहुत काफ़ी काफी था थी थे है लगा लगी लग रहा रही मुझे ये यह वो वह एकदम बिल्कुल बिलकुल सा सी`.split(/\s+/));
/** "That was hard" as an answer. With anything more in it, like "hard, and my arm is numb", the coach hears all of it, after the danger check. */
export function feltOf(words: string): Felt | null {
  const all = words.toLowerCase().split(/[^\p{L}\p{M}']+/u).filter(Boolean), said = FELT.filter(([, r]) => r.test(words));
  return said.length === 1 && all.every((w) => PLAIN.has(w) || said[0][1].test(w)) ? said[0][0] : null;
}
