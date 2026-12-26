"use client";
import type { EveningIs } from "@/evening/turn";

// In a file of its own and without the checker the rest uses, because the home page asks this too and should stay small.

const ALL: readonly EveningIs[] = ["closed", "out", "done", "ready"];
/** Is there an evening talk for this person now? `away`: nobody could say. */
export async function standing(): Promise<EveningIs | "away"> {
  try {
    const r = await fetch("/api/evening", { cache: "no-store", signal: AbortSignal.timeout(10_000) }), { is } = (await r.json()) as { is?: unknown };
    return ALL.find((x) => x === is) ?? "away";
  } catch { return "away"; }
}
