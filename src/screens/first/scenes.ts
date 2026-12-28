import { SWITCHES } from "@/switches";
import buddy from "../../../content/words/new/buddy.json";
import front from "../../../content/words/new/front.json";
import { TAUGHT } from "../shell/languages";
import { sayIn } from "../shell/more";
import { Ask, Lunch, Mind, Rhythm, Sleep } from "./demos";
import { Beside, Day, Safety, Squat, Tongues } from "./demos.new";
import type { Scene } from "./scene";

const BEFORE: readonly Scene[] = [
  { id: "squat", place: "lake", title: "first.squat.title", text: "first.squat.text" },
  { id: "ask", place: "gym", title: "first.ask.title", text: "first.ask.text", Demo: Ask },
  { id: "lunch", place: "thali", title: "first.lunch.title", text: "first.lunch.text", Demo: Lunch },
  { id: "mind", place: "bank", title: "first.mind.title", text: "first.mind.text", Demo: Mind },
  { id: "sleep", place: "reeds", title: "first.sleep.title", text: "first.sleep.text", Demo: Sleep },
  { id: "rhythm", place: "temple", title: "first.rhythm.title", text: "first.rhythm.text", Demo: Rhythm },
];

const line = (key: keyof typeof front, blanks?: Record<string, number>) => (language: string) => sayIn(front, language)(key, blanks);
/** What the app does today. A part that is switched off isn't spoken of. */
const NOW: readonly Scene[] = [
  { id: "squat", place: "lake", title: "first.squat.title", text: "first.squat.text" },
  { id: "ask", place: "turn", title: "first.ask.title", text: "first.ask.text", Demo: Ask },
  ...(SWITCHES.camera ? [{ id: "camera", place: "gym", title: line("front.camera.title"), text: line("front.camera.text"), Demo: Squat } as const] : []),
  { id: "day", place: "thali", title: line("front.day.title"), text: line("front.day.text"), Demo: Day },
  SWITCHES.buddy ? { id: "buddy", place: "temple", title: (l) => sayIn(buddy, l)("buddy.title"), text: (l) => sayIn(buddy, l)("buddy.text"), Demo: Beside }
    : { id: "rhythm", place: "temple", title: "first.rhythm.title", text: "first.rhythm.text", Demo: Rhythm },
  { id: "safety", place: "bank", title: line("front.safety.title"), text: line("front.safety.text"), Demo: Safety },
  { id: "languages", place: "reeds", title: line("front.languages.title", { n: TAUGHT.length }), text: line("front.languages.text"), Demo: Tongues },
];
export const SCENES = SWITCHES.front ? NOW : BEFORE;
