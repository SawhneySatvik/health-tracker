import type { Contact, Side } from "@taal/cards";
import { SIDES, hand, tag } from "./bones.ts";
import { add, dot, scale, sub, turned, undo, type Vec } from "./math.ts";
import type { Rest } from "./rest.ts";
import { SKIN_BONES, onSkin, type Move } from "./skin.ts";
import type { Pull } from "./solve.ts";
import { massOf } from "./volume.ts";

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

/** Every mark that follows one of these bones the most. */
const skinBy = (rest: Rest, bones: RegExp) => { const key = bones.source; marksOf(rest, ""); const known = spots.get(rest)!; if (!known.has(key)) known.set(key, rest.marks.flatMap((m, i) => (bones.test(SKIN_BONES[m.on[m.by.indexOf(Math.max(...m.by))]]) ? [i] : []))); return known.get(key)!; };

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
    case "shin": return [low([...of("knee"), ...of("shin").slice(0, 2), ...skinBy(rest, new RegExp(`^(knee_.|calf)_${tag(pin.side!)}$`))], s), low([of("shin")[2], ...of("instep")], s)];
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

/** What must not go through things although nobody asked it to touch: a foot on its way, the heel of a raised foot, the seat behind a back. */
export function guards(pins: Pin[], rest: Rest, surface: (on: Pin["on"]) => Surface): Pull[] {
  if (!pins.length) return [];
  const has = (part: string, side: Side | null = null) => pins.find((p) => p.part === part && p.side === side), out: Pull[] = [];
  const clear = (marks: number[], s: Surface) => out.push({ ...low(marks, s), between: [s.at, Infinity] });
  for (const side of SIDES) {
    const of = (name: string) => marksOf(rest, `${name}_${tag(side)}`), ball = has("ball", side), heel = has("heel", side);
    if (!heel) clear(of("heel"), surface(ball?.on ?? "floor"));
    if (!ball) clear([...of("ball"), ...of("toe")], surface(heel?.on ?? "floor"));
  }
  const lying = pins.find((p) => ["back", "shoulders", "hip", "chest", "side"].includes(p.part) && (p.on === "floor" || p.on === "wall"));
  if (lying) for (const marks of [skinBy(rest, /^(pelvis|spine_.*|hip_.*|leg_top.*)$/), marksOf(rest, "head")]) clear(marks, surface(lying.on));
  return out;
}

/** Twelve ways to look at the ground, like a clock. */
const CLOCK = Array.from({ length: 12 }, (_, i): Vec => [Math.sin((i * Math.PI) / 6), 0, Math.cos((i * Math.PI) / 6)]);
/** The spot on the ground a body can keep its weight over: how far it reaches each way. */
export type Ground = readonly number[];
/** How much of the edge isn't used. Nobody stands with their weight on the very rim of the foot. */
const EDGE = 0.2;
/** Every mark that presses down when this part is on something. */
export const underOf = (p: Pin, rest: Rest) => ({ ball: ["ball", "toe"], hand: ["hand", "fingers"], shin: ["knee", "shin", "instep"] }[p.part as string] ?? [p.part]).flatMap((n) => marksOf(rest, p.side ? `${n}_${tag(p.side)}` : n));
export function groundOf(pins: Pin[], rest: Rest, moves: Move[]): Ground | null {
  if (!pins.length || pins.some((p) => p.on === "wall")) return null;
  const at = pins.flatMap((p) => underOf(p, rest)).map((i) => onSkin(moves, rest.marks[i]));
  return CLOCK.map((way) => { const far = at.map((p) => dot(p, way)), most = Math.max(...far); return most - (most - Math.min(...far)) * EDGE; });
}
/** Keeps the weight over that spot. */
export function balance(rest: Rest, g: Ground): Pull[] {
  const { points, share } = massOf(rest);
  return CLOCK.map((along, i) => ({ marks: [], points, share, along, to: 0, firm: 0.1, between: [-Infinity, g[i]] }));
}
