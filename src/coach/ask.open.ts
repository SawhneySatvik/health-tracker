import type { TurnAsk, TurnEvent } from "@/turn";

export type Said = { words: string } | { sound: Uint8Array<ArrayBuffer> };
export type Asks = (ask: Omit<TurnAsk, "words">, said: Said, signal: AbortSignal) => AsyncGenerator<TurnEvent>;
/** The preview without live talk sends nothing anywhere. The page answers in its place. */
export const askCoach: Asks = async function* () { yield { is: "resting" } as TurnEvent; };
