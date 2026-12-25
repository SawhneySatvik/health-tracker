import type { Card, Order, Side, View } from "@taal/cards";

/** The body's own clock. Copied the instant the person starts to speak. */
export interface BodyMoment {
  move: string; moment: string;
  /** 0 at the start of the moment, 1 at its end. */
  through: number;
  rep: number; side: Side | "both"; view: View; speed: number; holding: boolean;
  /** Milliseconds since 1970. */
  at: number;
}

/** What someone picked for their figure. Only these choices are saved. */
export interface Person {
  shape: "woman" | "man";
  height_cm: number;
  /** 0 slim, 0.5 middle, 1 heavy. */ build: number;
  /** 0 soft, 1 strong. */ muscle: number;
  /** 0 straight, 1 full. */ curves: number;
  skin: string; hair: string; wear: string;
}

/** Metres, y up, facing +z, the mover's left at +x. */
export type Skeleton = Record<string, { at: [number, number, number]; turn: [number, number, number, number] }>;
export interface Fault { check: number; moment: string; through: number; what: string; by: number }

/** The body on a page. */
export interface Stage {
  open(o: { person: Person; place: string; light: "day" | "night"; quality: "full" | "light" }): Promise<void>;
  play(card: Card, o: { reps: number; side?: Side; range?: Record<string, number> }): void;
  obey(order: Order): void;
  now(): BodyMoment;
  on(what: "moment" | "rep" | "set_done", tell: (m: BodyMoment) => void): () => void;
  close(): void;
}
