import type { Fact } from "@taal/sight";

/** What the page asks of the worker. The picture goes over whole and is thrown away there. */
export type Ask = { do: "open"; home: string; chip: Chip; depthAllowed?: number } | { do: "look"; at: number; picture: ImageBitmap };
/** What comes back. Never a picture and never a point of the body: only what was made of them. */
export type Tell = { is: "ready" } | { is: "failed"; why: "no_signal" | "unsupported" } | { is: "seen"; fact: Fact; ms: number } | { is: "refused"; where: string };
/** The graphics chip, or the processor. */
export type Chip = "GPU" | "CPU";
