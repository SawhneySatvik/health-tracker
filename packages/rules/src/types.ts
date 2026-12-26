import type { Side } from "@taal/cards";
import type * as Kept from "@taal/store";
import type { Setup } from "@taal/store";

export type Gate = "go" | "gentle" | "doctor";
export type Mark = "today_over" | "no_weight_goals";
/** The shapes a person's own answers are kept in. The rules need no ids. */
export type { Screen, Setup } from "@taal/store";
export type Concern = Omit<Kept.Concern, "id">;
export type Medicine = Omit<Kept.Medicine, "id" | "strength">;
/** Everything the rules may know about someone. Nothing said in Mind is in here, only what it adds up to. */
export interface Person { setup: Setup; concerns: Concern[]; medicines: Medicine[]; marks: Mark[]; age: number | null; facts: Facts }

export interface Facts {
  day: string; sleep_hours: number | null; protein_g: [number, number] | null; energy_kcal: [number, number] | null;
  needs_kcal: number | null; bmi: number | null; last_meal: string | null; marks: Mark[];
  load: Record<string, number>; worked: Record<string, string>; pain: { part: string; side?: Side }[];
  mood: "low" | "okay" | "good" | null; minutes: number; beats: number; gate: Gate; /** A doctor knows, and has said yes. */ agreed: boolean;
}
/** `what` and `to` are ids of a move, dish, breath or plan item. An unknown id is refused. */
export interface PlanChange { on: "set" | "move" | "meal" | "breath" | "sleep"; do: "add" | "remove" | "swap" | "shift" | "lighten"; what: string; to?: string }
export interface Idea { from: "move" | "food" | "mind" | "health"; change: PlanChange; why: string[] }
export interface Decision { taken: Idea[]; trimmed: { idea: Idea; rule: string }[]; dropped: { idea: Idea; rule: string }[] }
export type Verdict = { ok: true } | { ok: false; rule: string; use?: string };
