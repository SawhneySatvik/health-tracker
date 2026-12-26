import { Ask, Lunch, Mind, Rhythm, Sleep } from "./demos";
import type { Scene } from "./scene";

export const SCENES: readonly Scene[] = [
  { id: "squat", place: "lake", title: "first.squat.title", text: "first.squat.text" },
  { id: "ask", place: "gym", title: "first.ask.title", text: "first.ask.text", Demo: Ask },
  { id: "lunch", place: "thali", title: "first.lunch.title", text: "first.lunch.text", Demo: Lunch },
  { id: "mind", place: "bank", title: "first.mind.title", text: "first.mind.text", Demo: Mind },
  { id: "sleep", place: "reeds", title: "first.sleep.title", text: "first.sleep.text", Demo: Sleep },
  { id: "rhythm", place: "temple", title: "first.rhythm.title", text: "first.rhythm.text", Demo: Rhythm },
];
