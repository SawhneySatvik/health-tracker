// The same field for a device that can't draw it: a plain picture that fades into the page, or the live body's own canvas. Nothing flies.
import type { Field } from "./field";
import { TALL } from "./field";
import type { Live } from "./live";
import type { Orb } from "./orb";
import { still, type Light, type PlaceId } from "./places";

export function flatField(host: HTMLElement, start: { light: Light }): Field {
  const img = document.createElement("img");
  img.alt = "";
  img.className = "flat";
  let light = start.light, place: PlaceId | null = null, here = 0, body: Live | null = null;
  const tall = matchMedia(TALL), missing = new Set<(p: PlaceId) => void>(), moves = new Set<(n: number) => void>(), followers = new Set<(s: number) => void>(), losers = new Set<(p: ReadonlySet<PlaceId>) => void>(), gone = new Set<PlaceId>();
  const tellLost = () => losers.forEach((tell) => tell(new Set(gone)));
  img.onerror = () => { const lost = place; img.remove(); if (lost) { missing.forEach((tell) => tell(lost)); gone.add(lost); tellLost(); } };
  img.onload = () => { if (place && gone.delete(place)) tellLost(); };

  const show = (to: PlaceId | null) => {
    if (to === place && img.dataset.light === light) return;
    place = to;
    if (!to) { body?.canvas.remove(); return img.remove(); }
    if (to === "live" || to === "was") {
      img.remove(); if (!body) return missing.forEach((tell) => tell(to));
      body.canvas.className = "flat"; return host.append(body.canvas);
    }
    body?.canvas.remove();
    img.dataset.light = light;
    img.src = still(to, light);
    if (!img.isConnected) host.append(img);
  };
  let was = 0, raf = requestAnimationFrame(function loop(now) { raf = requestAnimationFrame(loop); if (place === "live") body?.fresh(); if (now - was > 30) { followers.forEach((tell) => tell(Math.min(0.05, (now - was) / 1000))); was = now; } });

  const orb: Orb = {
    place() {}, gather() {}, mood() {}, level() {},
    show(on) { here = on ? 1 : 0; moves.forEach((tell) => tell(here)); return Promise.resolve(); },
    get here() { return here; },
    onMove(tell) { moves.add(tell); return () => { moves.delete(tell); }; },
  };
  return {
    go(to, o = {}) { o.turn?.(); show(to); o.landed?.(); return Promise.resolve(); },
    hold(from, to, k) { show(k < 0.5 ? from : to); },
    light(to) { light = to; show(place); },
    ready() {}, stood() {}, live(to) { body?.canvas.remove(); body = to; if (to && place === "live") { place = null; show("live"); } }, words() {}, keep() {}, back() {}, over() {}, speed() {}, calm() {},
    clear(on) { img.hidden = on; if (body) body.canvas.hidden = on; },
    follow(tell) { followers.add(tell); return () => { followers.delete(tell); }; },
    onMissing(tell) { missing.add(tell); return () => { missing.delete(tell); }; },
    onLost(tell) { tell(new Set(gone)); losers.add(tell); return () => { losers.delete(tell); }; },
    again() { const at = place; gone.clear(); tellLost(); place = null; img.removeAttribute("src"); show(at); return Promise.resolve(); },
    pixels: () => new Float32Array(),
    orb, get tall() { return tall.matches; }, kind: "flat", measure: () => 0,
    close() { cancelAnimationFrame(raf); img.remove(); body?.canvas.remove(); followers.clear(); },
  };
}
