import { rowOf, type Pattern } from "@taal/rules";
import { keysOf, onFloor, type Plan } from "@taal/sight";
import { SWITCHES } from "@/switches";
import all from "../../content/sight/plan.json";

const PLANS = all as unknown as Readonly<Record<string, Plan>>;
/** The movements the camera can count, the squat first. The others are read from their cards, and are there only with their own switch. */
export const WATCHED: readonly string[] = [...(SWITCHES.camera ? ["squat"] : []), ...(SWITCHES.camera && SWITCHES.watch ? Object.keys(PLANS) : [])];
export const canWatch = (move: string) => WATCHED.includes(move);
/** Twenty at once are too many to choose from. The names of the parts are the ones in the library. */
const IN: Partial<Record<Pattern, Part>> = { legs: "legs", hips: "legs", arms: "arms", shoulders: "arms", push: "arms", back: "arms", pulse: "pulse" };
export type Part = "legs" | "arms" | "pulse";
/** Each with the names the library has for what is in it. */
export const PARTS = { legs: ["legs"], arms: ["arms", "push", "back"], pulse: ["pulse"] } as const satisfies Record<Part, readonly string[]>;
export const partOf = (move: string): Part => IN[rowOf(move)?.pattern ?? "legs"] ?? "legs";
/** What the counter needs to know. The squat has a counter of its own, tried out for longer, so there is none for it. */
export const planFor = (move: string): Plan | undefined => (move === "squat" ? undefined : PLANS[move]);
/** How they begin, for the outline to stand in and for what is said. */
export const beginsAs = (move: string): "side" | "front" | "sit" | "floor" => { const p = planFor(move); return !p ? "side" : p.view === "front" ? "front" : p.start.knee! > 60 ? "sit" : onFloor(p) ? "floor" : "side"; };
/** They begin in a pose of their own, with the back bent or the feet apart. Just standing there is not enough, so the outline is pointed at. */
export const beginsPosed = (move: string): boolean => { const p = planFor(move); return p !== undefined && beginsAs(move) !== "sit" && beginsAs(move) !== "floor" && keysOf(p).some((k) => Math.abs(p.start[k]!) > 25); };
