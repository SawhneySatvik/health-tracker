// A place that is drawn as it happens, on a canvas of its own, instead of filmed. The field copies it like a film's frame.
import type { Shot } from "./films";

export type Focus = readonly [number, number, number, number];

export interface Live {
  /** Square, opaque, and never put on the page. Its picture must still be there when the field copies it: draw it inside `fresh`, or in `follow`. */
  canvas: HTMLCanvasElement;
  /** Where the person is: across, down, how far they reach, and how much colour the place around them keeps. */
  focus(): Focus;
  /** Is there a new picture? Asked once a frame while it is on show, just before it is copied. */
  fresh(): boolean;
}

const MIDDLE: Focus = [0.5, 0.5, 0.42, 0.6];

/** One shot for both lights: whoever draws the canvas changes its light. */
export function liveShot() {
  let live: Live | null = null;
  const drawn = () => live !== null && live.canvas.width > 0 && live.canvas.height > 0;
  const shot: Shot = { key: "live", place: "live", light: "night", get source() { return drawn() ? live!.canvas : null; }, fresh: false };
  return {
    shot,
    /** Someone is drawing it, even if the first picture isn't there yet. */
    has: () => live !== null,
    set(source: Live | null) { live = source; shot.fresh = source !== null; },
    /** Asks for a new picture. True when there is one to copy. */
    look(): boolean {
      if (!live) return false;
      if (live.fresh()) shot.fresh = true;
      return shot.fresh && drawn();
    },
    focus: (): Focus => live?.focus() ?? MIDDLE,
  };
}
