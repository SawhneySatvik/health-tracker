import type { Contact, Side } from "@taal/cards";
import { SIDES, hand, tag } from "./bones.ts";
import { add, dot, scale, sub, turned, undo, type Vec } from "./math.ts";
import type { Rest } from "./rest.ts";
import { onSkin, type Move } from "./skin.ts";
import type { Pull } from "./solve.ts";

/** Something flat to rest on: `out` points away from it, and it lies `at` metres along that. */
export interface Surface { out: Vec; at: number }
/** How high our own furniture is, in metres. An ordinary chair, a gym bench, a low aerobic step. */
export const HEIGHT = { floor: 0, chair: 0.45, bench: 0.43, step: 0.2 } as const;

/** One part of the body held to one surface. `held` is where it was put down, along the surface. */
export interface Pin { key: string; part: Contact["part"]; side: Side | null; on: Contact["on"]; held: number[] | null }

const PAIRED = ["heel", "ball", "knee", "hand", "forearm", "elbow", "shin", "hip", "side"];
export const TRUNK = ["hip", "chest", "back", "shoulders", "head", "side"];
export function pinsOf(contacts: Contact[]): Pin[] {
  return contacts.flatMap((c): Pin[] => (PAIRED.includes(c.part) ? (c.side ? [c.side] : SIDES) : [null]).map((side) => ({ key: `${c.part}${side ? `_${tag(side)}` : ""}:${c.on}`, part: c.part, side, on: c.on, held: null })));
}

/** Which arm or leg has to give for this pin. */
export const limbOf = (p: Pin) => (!p.side || TRUNK.includes(p.part) ? null : `${["hand", "forearm", "elbow"].includes(p.part) ? "arm" : "leg"}_${tag(p.side)}`);

const spots = new WeakMap<Rest, Map<string, number[]>>();
/** The numbers of the marks with this name. */
export function marksOf(rest: Rest, part: string): number[] {
  let known = spots.get(rest);
  if (!known) { known = new Map(); for (const [i, m] of rest.marks.entries()) known.set(m.part, [...(known.get(m.part) ?? []), i]); spots.set(rest, known); }
  return known.get(part) ?? [];
}

/** A pull for each point, that keeps a stiff part flat on the surface. `heights` are measured with the part lying flat. */
const flat = (marks: number[], heights: number[], s: Surface): Pull[] => marks.map((m, i) => ({ marks: [m], share: [1], along: s.out, to: s.at + heights[i] }));
const low = (marks: number[], s: Surface): Pull => ({ marks, share: "lowest", along: s.out, to: s.at });
const even = (marks: number[]) => marks.map(() => 1 / marks.length);

/** What keeps the part on the surface. */
function pressing(pin: Pin, rest: Rest, s: Surface): Pull[] {
  const of = (name: string) => marksOf(rest, pin.side ? `${name}_${tag(pin.side)}` : name), sole = (ids: number[]) => ids.map((i) => Math.max(0, rest.marks[i].at[1]));
  switch (pin.part) {
    case "heel": return flat(of("heel"), sole(of("heel")), s);
    case "ball": return flat([...of("ball"), ...of("toe")], sole([...of("ball"), ...of("toe")]), s);
    case "hand": {
      const turn = undo(rest.bind[`hand_${tag(pin.side!)}`]), depth = of("hand").map((i) => -hand(pin.side!) * turned(turn, sub(rest.marks[i].at, rest.joints[`hand_${tag(pin.side!)}`]))[0]), most = Math.max(...depth);
      return flat(of("hand"), depth.map((d) => most - d), s);
    }
    case "shin": return [low([...of("knee"), of("shin")[0]], s), low([of("shin")[2], ...of("instep")], s)];
    case "forearm": return [low(of("forearm").slice(0, 2), s), low(of("forearm").slice(2), s)];
    default: return [low(of(pin.part), s)];
  }
}
/** Groups of points whose middle must not slide. Two groups also hold the part's direction. */
function gripping(pin: Pin, rest: Rest): number[][] {
  const of = marksOf(rest, pin.side ? `${pin.part}_${tag(pin.side)}` : pin.part);
  if (pin.part === "ball" || pin.part === "hand") { const half = of.length / 2; return [of.slice(0, half), of.slice(half)]; }
  return [of];
}
const alongside = (s: Surface): [Vec, Vec] => (Math.abs(s.out[1]) > 0.5 ? [[1, 0, 0], [0, 0, 1]] : [[1, 0, 0], [0, 1, 0]]);

/** Every pull for a pin: always pressing down, and once it has been put down, not sliding either. */
export function pullsOf(pin: Pin, rest: Rest, s: Surface): Pull[] {
  const press = pressing(pin, rest, s);
  if (!pin.held) return press;
  return [...press, ...slides(pin, rest, s).map((p, i) => ({ ...p, to: pin.held![i] }))];
}
const slides = (pin: Pin, rest: Rest, s: Surface): Pull[] => gripping(pin, rest).flatMap((marks) => alongside(s).map((along) => ({ marks, share: even(marks), along, to: 0 })));

/** Where a pull's points are now, along its direction. */
export function reading(p: Pull, rest: Rest, moves: Move[]): number {
  const h = p.marks.map((m) => dot(onSkin(moves, rest.marks[m]), p.along));
  return p.share === "lowest" ? Math.min(...h) : h.reduce((a, x, i) => a + x * (p.share as number[])[i], 0);
}
/** Remembers where a part has just been put down. */
export const putDown = (pin: Pin, rest: Rest, s: Surface, moves: Move[]): Pin => ({ ...pin, held: slides(pin, rest, s).map((p) => reading(p, rest, moves)) });
/** The middle of a pinned part, for checking that it stays. */
export function middleOf(pin: Pin, rest: Rest, moves: Move[]): Vec {
  const ids = gripping(pin, rest).flat();
  return scale(ids.map((i) => onSkin(moves, rest.marks[i])).reduce(add), 1 / ids.length);
}
