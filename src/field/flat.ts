// The same field for a device that can't draw it: a plain picture that fades into the page. Nothing flies.
import type { Field } from "./field";
import { TALL } from "./field";
import type { Orb } from "./orb";
import { still, type Light, type PlaceId } from "./places";

export function flatField(host: HTMLElement, start: { light: Light }): Field {
  const img = document.createElement("img");
  img.alt = "";
  img.className = "flat";
  let light = start.light, place: PlaceId | null = null, here = 0;
  const tall = matchMedia(TALL), missing = new Set<(p: PlaceId) => void>(), moves = new Set<(n: number) => void>(), followers = new Set<(s: number) => void>();
  img.onerror = () => { const lost = place; img.remove(); if (lost) missing.forEach((tell) => tell(lost)); };

  const show = (to: PlaceId | null) => {
    if (to === place && img.dataset.light === light) return;
    place = to;
    if (!to) return img.remove();
    // the body can't be drawn here either
    if (to === "live") { img.remove(); return missing.forEach((tell) => tell(to)); }
    img.dataset.light = light;
    img.src = still(to, light);
    if (!img.isConnected) host.append(img);
  };
  let was = 0, raf = requestAnimationFrame(function loop(now) { raf = requestAnimationFrame(loop); if (now - was > 30) { followers.forEach((tell) => tell(Math.min(0.05, (now - was) / 1000))); was = now; } });

  const orb: Orb = {
    place() {}, gather() {}, mood() {}, level() {},
    show(on) { here = on ? 1 : 0; moves.forEach((tell) => tell(here)); return Promise.resolve(); },
    get here() { return here; },
    onMove(tell) { moves.add(tell); return () => { moves.delete(tell); }; },
  };
  return {
    go(to, o = {}) { show(to); o.landed?.(); return Promise.resolve(); },
    hold(from, to, k) { show(k < 0.5 ? from : to); },
    light(to) { light = to; show(place); },
    ready() {}, live() {}, words() {}, keep() {}, back() {}, over() {}, speed() {}, calm() {},
    clear(on) { img.hidden = on; },
    follow(tell) { followers.add(tell); return () => { followers.delete(tell); }; },
    onMissing(tell) { missing.add(tell); return () => { missing.delete(tell); }; },
    pixels: () => new Float32Array(),
    orb, get tall() { return tall.matches; }, kind: "flat", measure: () => 0,
    close() { cancelAnimationFrame(raf); img.remove(); followers.clear(); },
  };
}
