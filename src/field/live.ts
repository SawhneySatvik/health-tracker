// A place that is drawn as it happens, on a canvas of its own, instead of filmed. The field copies it like a film's frame.
import type { Shot } from "./films";

export type Focus = readonly [number, number, number, number];

export interface Live {
  /** Square, opaque, and put on the page only where there is no 3D to copy it into. Its picture must still be there when the field copies it: draw it inside `fresh`, or in `follow`. */
  canvas: HTMLCanvasElement;
  /** Where the person is: across, down, how far they reach, and how much colour the place around them keeps. */
  focus(): Focus;
  /** Is there a new picture? Asked once a frame while it is on show, just before it is copied. */
  fresh(): boolean;
}

const MIDDLE: Focus = [0.5, 0.5, 0.42, 0.6];

/** One shot for both lights: whoever draws the canvas changes its light. */
export function liveShot() {
  let live: Live | null = null, kept: HTMLCanvasElement | null = null, stood: Focus = MIDDLE;
  const drawn = () => live !== null && live.canvas.width > 0 && live.canvas.height > 0;
  const shot: Shot = { key: "live", place: "live", light: "night", get source() { return drawn() ? live!.canvas : null; }, fresh: false };
  const was: Shot = { key: "was", place: "was", light: "night", get source() { return kept; }, fresh: false };
  return {
    shot,
    /** The picture as it was at the last `keep`. */
    was,
    /** Copies the picture that is there now, so the body can become something else while the old one breaks up. */
    keep() {
      if (!drawn()) return;
      const { canvas } = live!;
      kept ??= document.createElement("canvas");
      kept.width = canvas.width; kept.height = canvas.height;
      kept.getContext("2d", { alpha: false })!.drawImage(canvas, 0, 0);
      stood = [...live!.focus()]; was.fresh = true;
    },
    stood: (): Focus => stood,
    /** Someone is drawing it, even if the first picture isn't there yet. */
    has: () => live !== null,
    set(source: Live | null) { live = source; shot.fresh = source !== null; if (!source) { kept = null; was.fresh = false; } },
    /** Asks for a new picture. True when there is one to copy. */
    look(): boolean {
      if (!live) return false;
      if (live.fresh()) shot.fresh = true;
      return shot.fresh && drawn();
    },
    focus: (): Focus => live?.focus() ?? MIDDLE,
  };
}
