"use client";
import type { Why } from "@/buddy/shapes";
import { SWITCHES } from "@/switches";
import table from "../../../content/words/new/buddy.json";
import changes from "../../../content/words/new/changes.json";
import { useMore } from "../shell/more";

/** Why something didn't work, as the page says it. `away` and `often` say what to do next, where `failed` only said that it didn't work. */
export type Said = "busy" | "own" | "enough" | "name" | "failed" | "away" | "often" | "copy";
export const saidOf = (why: Why | null): Said | null => (!why ? null : why === "busy" || why === "own" || why === "enough" || why === "name" ? why : !SWITCHES.flows || (SWITCHES.close && why === "none") ? "failed" : why === "often" ? "often" : "away");
export function useSaid(): (said: Said) => string {
  const { say } = useMore(table), { say: more } = useMore(changes);
  return (s) => (s === "often" ? say("with.often.text") : s === "away" || s === "copy" ? more(`will.no.${s}`) : say(`buddy.why.${s}`));
}
