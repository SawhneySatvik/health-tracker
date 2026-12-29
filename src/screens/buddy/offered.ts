import type { Came, Nudge, Shown } from "@/buddy/shapes";

/** Which lines fit the day of the other one, the best first. Nobody is hurried on a rest day, or told "well done" before they began. */
const FITS: Record<Shown["today"] | "quiet", readonly Nudge[]> = { quiet: ["kind", "here", "eat", "go", "tonight", "thanks"], moved: ["proud", "here", "rest", "eat", "thanks"], rest: ["rest", "here", "eat", "thanks"], not_yet: ["go", "tonight", "here", "eat", "kind", "thanks"] };
/** `may` is what our server lets through. Whoever has just been nudged finds "thank you" in front, but after quiet days the kind line stays first. */
export function offered(may: readonly Nudge[], them: Pick<Shown, "today" | "quiet"> | null, came: readonly Came[]): Nudge[] {
  const fits = them ? FITS[them.quiet ? "quiet" : them.today].filter((n) => may.includes(n)) : [...may], fresh = came.some((c) => !c.seen && c.what !== "thanks");
  return fresh && !them?.quiet && may.includes("thanks") ? ["thanks", ...fits.filter((n) => n !== "thanks")] : fits;
}
