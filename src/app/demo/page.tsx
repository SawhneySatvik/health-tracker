import type { Card } from "@taal/cards";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TAUGHT, type Taught } from "@/screens/shell/languages";
import { TourPage } from "@/screens/tour/TourPage";
import { card } from "@/server/cards";
import { SWITCHES } from "@/switches";
import words from "../../../content/words/new/tour.json";

export const metadata: Metadata = { title: words["tour.try"].en, description: words["tour.end.text"].en };
/** What the body needs of a movement, without the words of its lesson. */
const bones = (c: Card): Card => ({ ...c, heard_as: [], checks: [], asks: [], caution: [], not_today: [], easier: [], harder: [], swap: [] });
/** Sitting by the lake, where a mat would lie on the water. */
const seat = () => { const c = card("easy_seat"); return c && { ...bones(c), kit: [] }; }, goblet = () => { const c = card("goblet_squat"); return c && bones(c); };

/** "Try the demo". The body's movements and what it answers come with the page, so they wait for nothing. */
export default function Page() {
  const squat = SWITCHES.tour ? card("squat") : null; if (!squat) notFound();
  const answer = (l: Taught) => (card("squat", l) ?? squat).mistakes.find((m) => m.id === "knees_cave")!.fix;
  return <TourPage bodies={{ squat: bones(squat), seat: seat() ?? bones(squat), goblet: goblet() ?? bones(squat) }} answers={Object.fromEntries(TAUGHT.map((l) => [l, answer(l)])) as Record<Taught, string>} />;
}
