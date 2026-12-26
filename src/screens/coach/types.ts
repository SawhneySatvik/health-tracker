import type { ReactNode } from "react";
import type { Box } from "@/field";

/** The coach as the person sees it. The page that holds it decides which, and when. */
export type CoachState = "away" | "arriving" | "listening" | "thinking" | "speaking" | "showing" | "danger" | "leaving";

/** `off` can be turned on. `refused` and `none` can't, so the panel asks for typing instead. */
/** `offline`: there may be a microphone, but nobody to hear it. */
export type CoachMic = "on" | "off" | "refused" | "none" | "offline";

export interface CoachCall { name: string; number: string }
export interface CoachTry { id: string; name: string }

export interface CoachProps {
  state: CoachState;
  /** How loud the voice is, 0 to 1: a number, or something to ask every frame. Without it the rings move by themselves. */
  level?: number | (() => number);
  /** What the person said, as it is understood. */
  heard?: string;
  /** The coach's words so far. Send the whole text each time it grows: only the new words fade in. */
  reply?: string;
  /** What the coach just changed, in a few words. */
  did?: string;
  /** Things to ask with one tap. */
  tries?: readonly CoachTry[];
  /** Shows every button at once: the warning signs. "list" is a long set of answers, which may scroll. */
  allTries?: boolean | "list";
  mic?: CoachMic;
  /** People to call. Shown large in `danger`. */
  calls?: readonly CoachCall[];
  /** For a talk of another kind: its own word for what is going on, its own buttons in place of the mic and the box, and what stands between. None of it is there in `danger`. */
  own?: { label: string; bar: ReactNode; more?: ReactNode };
  /** Small type at the top, such as "Sample talk". */
  note?: string;
  /** The words on the page that break up and gather into the orb. Asked when it arrives, while they are still in view. */
  from?: () => HTMLElement[];
  /** Where the body is on screen, for the pixels sent to it while `showing`. */
  body?: () => Box | null;
  /** The orb is all the way there. Go on to `listening`. */
  onArrived?: () => void;
  /** It is gone, and the page's words are back. Go on to `away`. */
  onLeft?: () => void;
  onMic?: () => void;
  onSend?: (text: string) => void;
  onTry?: (id: string) => void;
  /** Done, or the Escape key. Go on to `leaving`. */
  onClose: () => void;
}
