import { Ask, Mind } from "./demos";
import type { Scene } from "./scene";

/** The preview shows what is open, and says that there is more. */
export const SCENES: readonly Scene[] = [
  { id: "squat", place: "lake", title: "first.squat.title", text: "preview.squat.text" },
  { id: "ask", place: "gym", title: "first.ask.title", text: "preview.ask.text", Demo: Ask },
  { id: "breath", place: "bank", title: "preview.breath.title", text: "preview.breath.text", Demo: Mind },
  { id: "last", place: "temple", title: "preview.last.title", text: "preview.last.text" },
];
