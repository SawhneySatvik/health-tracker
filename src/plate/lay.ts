// Where each dish of a meal stands on the plate. The middle of the plate is 0, its flat part ends at 1, and down is down.
import { drawingOf, type Drawing } from "./drawn";

export interface Spot { /** Which part of the meal. */ part: number; dish: string; drawing: Drawing; x: number; y: number; /** How far it reaches. */ r: number; /** Its pictures, the lowest first: where, and how big, from its own middle. */ pics: { x: number; y: number; r: number }[] }

/** So many side by side: how far they are from the middle, and how far all of them reach, when each reaches 1. */
const RINGS: Record<number, [number, number]> = { 1: [0, 1], 2: [1, 2], 3: [1.16, 2.16], 4: [1.42, 2.42], 5: [1.71, 2.71], 6: [2, 3] };
const MOST = 6;

function group(d: Drawing, n: number): { r: number; pics: Spot["pics"] } {
  if (d.lies === "one") { const r = d.wide * (1 + 0.1 * Math.min(2, n - 1)); return { r, pics: [{ x: 0, y: 0, r }] }; }
  if (d.lies === "stack") { const by = d.wide * 0.13, all = Math.min(n, 4), mid = (all - 1) / 2; return { r: d.wide + by * mid * 1.25, pics: Array.from({ length: all }, (_, i) => ({ x: (i - mid) * by, y: (mid - i) * by * 0.75, r: d.wide })) }; }
  const all = Math.min(n, MOST), [out, whole] = RINGS[all], r = d.wide * (all > 3 ? 0.86 : 1);
  return { r: r * whole, pics: Array.from({ length: all }, (_, i) => { const a = (i / all) * 2 * Math.PI - (all === 2 ? 0.25 : Math.PI / 2); return { x: Math.cos(a) * out * r, y: Math.sin(a) * out * r, r }; }) };
}

const GAP = 0.025;
/** Pushes the circles apart and back onto the plate until they lie free. Null when they can't. */
function settle(all: { x: number; y: number; r: number }[]): boolean {
  for (let turn = 0; turn < 240; turn++) {
    let worst = 0;
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j], dx = b.x - a.x || 0.001, dy = b.y - a.y || 0.001, far = Math.hypot(dx, dy), over = a.r + b.r + GAP - far;
      if (over <= 0) continue;
      worst = Math.max(worst, over); const push = (over / far) * 0.5; a.x -= dx * push; a.y -= dy * push; b.x += dx * push; b.y += dy * push;
    }
    for (const c of all) { const far = Math.hypot(c.x, c.y), most = Math.max(0, 1 - c.r); if (far > most) { worst = Math.max(worst, far - most); const k = far ? most / far : 0; c.x *= k; c.y *= k; } }
    if (worst < 0.004) return true;
  }
  return false;
}

/** Bowls along the far edge, bread and rice near the hand, as on a thali, and all of it as large as fits. The same meal always lies the same way. */
export function lay(parts: readonly { dish: string; n: number }[]): Spot[] {
  const made = parts.map((p, part) => ({ part, dish: p.dish, drawing: drawingOf(p.dish), ...group(drawingOf(p.dish), p.n) }));
  if (made.length === 1) { const [m] = made, k = Math.min(1.7, 0.86 / m.r); return [{ ...m, x: 0, y: 0, r: m.r * k, pics: m.pics.map((p) => ({ x: p.x * k, y: p.y * k, r: p.r * k })) }]; }
  const near = made.filter((m) => m.r > 0.34).sort((a, b) => b.r - a.r), far = made.filter((m) => m.r <= 0.34);
  const start = new Map([...near.map((m, i) => [m, { x: near.length === 1 ? 0 : (i / (near.length - 1) - 0.5) * 1.1, y: far.length ? 0.45 : 0.05 * i }] as const), ...far.map((m, i) => { const a = Math.PI * (near.length ? 0.92 - 0.84 * ((i + 0.5) / far.length) : (far.length === 2 ? 0.93 : 0.8) - (2 * i) / far.length); const out = made.length === 2 ? 0.44 : 0.68; return [m, { x: Math.cos(a) * out, y: -Math.sin(a) * out }] as const; })]);
  for (let k = 1.4; ; k -= 0.03) {
    const all = made.map((m) => ({ ...start.get(m)!, r: m.r * k }));
    if (!settle(all) && k > 0.2) continue;
    return made.map((m, i) => ({ part: m.part, dish: m.dish, drawing: m.drawing, x: all[i].x, y: all[i].y, r: all[i].r, pics: m.pics.map((p) => ({ x: p.x * k, y: p.y * k, r: p.r * k })) }));
  }
}
