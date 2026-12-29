import type { Fact, Plan } from "@taal/sight";

/** What the page asks of the worker. The picture goes over whole and is thrown away there. */
export type Ask = { do: "open"; home: string; chip: Chip } | /** What to count from now on, from nothing. */ ({ do: "count"; n: number } & Count) | { do: "look"; at: number; picture: ImageBitmap };
/** Without a plan it is the squat. `depthAllowed` is only for that one. */
export interface Count { plan?: Plan; depthAllowed?: number }
/** What comes back. Never a picture and never a point of the body: only what was made of them. */
export type Tell = { is: "ready" } | { is: "failed"; why: "no_signal" | "unsupported" } | { is: "seen"; /** Which movement it belongs to: the number it was asked with. */ n: number; fact: Fact; ms: number } | { is: "refused"; where: string };
/** The graphics chip, or the processor. */
export type Chip = "GPU" | "CPU";
