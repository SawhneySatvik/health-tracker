import type { Language } from "@taal/cards";
import { fixed, type Sign } from "@taal/rules";
import type { CoachTry } from "./types";

/** "Something's wrong", and which: large taps that need no signal and no model. */
const TAPS: readonly Sign[] = ["emergency", "dizzy", "sharp_pain", "low_sugar", "despair", "starving"];
export const signTries = (language: string, back: string): CoachTry[] => [...TAPS.map((s) => ({ id: `sign:${s}`, name: fixed(`l_${s}` as "l_dizzy", language as Language) })), { id: "back", name: back }];
