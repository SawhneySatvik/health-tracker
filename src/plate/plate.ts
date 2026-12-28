// The plate with the real meal on it: a square canvas that the field shows like the live body. It is drawn again only when something changes.
import type { Light, Live } from "@/field";
import { lay, type Spot } from "./lay";
import { pictureOf } from "./drawn";

export interface Part { dish: string; n: number }
/** Where the plate stands in the square picture: across, down, and how far its rim reaches. All from 0 to 1. */
export interface Place { x: number; y: number; r: number }

/** In its picture the plate's rim is at .84 and its flat part ends at .665. */
const RIM = 0.84;
/** Where its flat part ends, as a part of the rim. */
export const FLAT = 0.665 / RIM;
const pictures = new Map<string, Promise<HTMLImageElement | null>>(), there = new Map<string, HTMLImageElement>();
/** Null when it can't be had now. It is asked for again the next time. */
function picture(src: string): Promise<HTMLImageElement | null> {
  let p = pictures.get(src);
  if (!p) {
    const img = new Image(); img.src = src;
    p = img.decode().then(() => { there.set(src, img); return img; }, () => { pictures.delete(src); return null; }); pictures.set(src, p);
  }
  return p;
}
const wanted = (spots: readonly Spot[], light: Light) => [pictureOf("cloth", light), pictureOf("plate", light), ...new Set(spots.map((s) => pictureOf(s.drawing.pic, light)))];
/** Gets a meal's pictures before it is shown. False when the plate itself is missing: then there is nothing to put a dish on. */
export async function readyFor(parts: readonly Part[], light: Light): Promise<boolean> { const all = await Promise.all(wanted(lay(parts), light).map(picture)); return Boolean(all[0] && all[1]); }

const sheet = (side: number) => { const c = document.createElement("canvas"); c.width = c.height = side; return c; };
/** From 0 to 1 for a square of the grid, the same each time. */
const chance = (x: number, y: number) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };

export class Plate implements Live {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private spots: Spot[] = [];
  private place: Place = { x: 0.53, y: 0.5, r: 0.36 };
  private light: Light;
  /** The whole picture without anything chosen, and the one it is changing from. */
  private now: HTMLCanvasElement | null = null; private old: HTMLCanvasElement | null = null;
  private mix = 1; private lamp = 0; private chosen: number | null = null; private lit = "#e6b68b"; private last = 0; private dirty = true;

  constructor(light: Light, side: number, private readonly still: () => boolean) { this.canvas = sheet(side); this.ctx = this.canvas.getContext("2d", { alpha: false })!; this.light = light; }

  /** Where the dishes are, for whoever listens for taps: from 0 to 1 across and down the picture. */
  get where(): (Spot & Place)[] { const { x, y, r } = this.place, k = r * FLAT; return this.spots.map((s) => ({ ...s, x: x + s.x * k, y: y + s.y * k, r: s.r * k })); }
  focus() { return [this.place.x, this.place.y, this.place.r * 1.25, 1] as const; }

  /** Another meal, or the same one changed. Its pictures should be there: see `readyFor`. */
  set(parts: readonly Part[], light: Light) { this.spots = lay(parts); this.light = light; this.chosen = null; this.lamp = 0; this.old = null; this.mix = 1; this.paint(); }
  /** The other light, slowly. */
  async lighting(light: Light) { if (light === this.light) return; this.light = light; const mine = this.spots; await Promise.all(wanted(mine, light).map(picture)); if (this.light !== light || this.spots !== mine) return; this.old = this.now; this.mix = this.still() ? 1 : 0; this.paint(); }
  stand(place: Place) { const p = this.place; if (Math.abs(p.x - place.x) + Math.abs(p.y - place.y) + Math.abs(p.r - place.r) < 0.004) return; this.place = place; this.old = null; this.mix = 1; this.paint(); }
  size(side: number) { if (side === this.canvas.width) return; this.canvas.width = this.canvas.height = side; this.old = null; this.mix = 1; this.paint(); }
  choose(part: number | null, lit: string) { this.lit = lit; if (part === null) { this.lamp = this.still() ? 0 : this.lamp; this.leaving = true; } else { this.leaving = false; if (part !== this.chosen) { this.chosen = part; this.lamp = this.still() ? 1 : 0; } } this.dirty = true; }
  private leaving = false;

  /** Everything but what is chosen, once, on a sheet of its own. */
  private paint() {
    const side = this.canvas.width, c = this.now && this.now !== this.old && this.now.width === side ? this.now : sheet(side), g = c.getContext("2d", { alpha: false })!, pic = (name: string) => there.get(pictureOf(name, this.light));
    g.globalAlpha = 1; const cloth = pic("cloth"), plate = pic("plate"), { x, y, r } = this.place; g.fillStyle = this.light === "day" ? "#c9c4b6" : "#120d0b"; g.fillRect(0, 0, side, side); if (cloth) g.drawImage(cloth, 0, 0, side, side);
    if (plate) { const half = (r / RIM) * side; g.drawImage(plate, x * side - half, y * side - half, half * 2, half * 2); }
    for (const s of [...this.spots].sort((a, b) => b.r - a.r)) this.dish(g, s);
    this.now = c; this.dirty = true;
  }
  private dish(g: CanvasRenderingContext2D, s: Spot, k = 1) {
    const img = there.get(pictureOf(s.drawing.pic, this.light)), side = this.canvas.width, { x, y, r } = this.place, to = r * FLAT * side;
    // its picture didn't come: a plain round shape stands there, so that there is something to tap
    if (!img) { g.fillStyle = this.light === "day" ? "#a3875a" : "#5b3a22"; g.beginPath(); g.arc(x * side + s.x * to, y * side + s.y * to, s.r * to * k, 0, 2 * Math.PI); return g.fill(); }
    for (const p of s.pics) { const half = (p.r / s.drawing.reach) * to * k; g.drawImage(img, x * side + (s.x + p.x * k) * to - half, y * side + (s.y + p.y * k) * to - half, half * 2, half * 2); }
  }

  /** Asked by the field once a frame. */
  fresh(): boolean {
    const now = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    if (this.mix < 1) { this.mix = Math.min(1, this.mix + dt / 0.9); this.dirty = true; if (this.mix === 1) this.old = null; }
    if (this.chosen !== null) { const to = this.leaving ? 0 : 1; if (this.lamp !== to) { this.lamp = to ? Math.min(1, this.lamp + dt / 0.26) : Math.max(0, this.lamp - dt / 0.2); this.dirty = true; } if (this.leaving && this.lamp === 0) { this.chosen = null; this.leaving = false; } }
    if (!this.dirty || !this.now) return false;
    this.dirty = false; this.draw(); return true;
  }
  private draw() {
    const g = this.ctx, side = this.canvas.width; g.globalAlpha = 1;
    if (this.old && this.mix < 1) { g.drawImage(this.old, 0, 0, side, side); g.globalAlpha = this.mix; }
    g.drawImage(this.now!, 0, 0); g.globalAlpha = 1;
    const s = this.chosen === null ? null : this.spots.find((x) => x.part === this.chosen); if (!s || !this.lamp) return;
    // the lamp moves to one dish: the rest steps back, and small squares stand around it
    const k = this.lamp * this.lamp * (3 - 2 * this.lamp); g.fillStyle = this.light === "day" ? `rgba(237,240,238,${0.46 * k})` : `rgba(6,6,9,${0.60 * k})`; g.fillRect(0, 0, side, side); this.dish(g, s, 1 + 0.05 * k);
    const { x, y, r } = this.place, to = r * FLAT * side, cx = x * side + s.x * to, cy = y * side + s.y * to, step = Math.max(4, Math.round(side / 150)), from = s.r * to * 1.05 + step * (0.6 + 1.6 * (1 - k)), box = Math.ceil((from + step * 3) / step);
    g.fillStyle = this.lit;
    for (let i = -box; i <= box; i++) for (let j = -box; j <= box; j++) { const px = Math.round(cx / step + i) * step, py = Math.round(cy / step + j) * step, far = Math.hypot(px - cx, py - cy), n = chance(px / step, py / step); if (far < from || far > from + step * 2.6 || (far > from + step && n > 0.45)) continue; const wide = step * (far > from + step ? 0.42 : 0.68); g.globalAlpha = k * (0.55 + 0.45 * n); g.fillRect(px - wide / 2, py - wide / 2, wide, wide); }
    g.globalAlpha = 1;
  }
}
