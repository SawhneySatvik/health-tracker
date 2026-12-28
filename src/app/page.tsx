import type { Card } from "@taal/cards";
import { still } from "@/field/places";
import { FirstPage } from "@/screens/first/FirstPage";
import { Story } from "@/screens/first/story/Story";
import { PREVIEW } from "@/screens/shell/preview";
import { card } from "@/server/cards";
import { SWITCHES } from "@/switches";

const STORY = SWITCHES.front && SWITCHES.story && !PREVIEW;
/** What the body needs of a movement, without the words of its lesson. The whole card is three times as long. No mat: these stand on water. */
const bones = (id: string, mistakes = false): Card | null => { const c = card(id); return c && { ...c, heard_as: [], say: {}, checks: [], asks: [], caution: [], not_today: [], evidence: [], easier: [], harder: [], swap: [], kit: c.kit.filter((k) => k !== "mat"), mistakes: mistakes ? c.mistakes : [] } as unknown as Card; };

/** Someone who only stands there works no muscle worth lighting. */
const standing = () => { const c = bones("mountain"); return c && { ...c, moments: c.moments.map((m) => ({ ...m, muscles: { ...m.muscles, main: [], help: [] } })) }; };

/** The first picture is asked for with the page itself, so it is there by the time the drawing starts. */
export default function Page() {
  // the story opens on the empty lake, where the live body will stand; whoever asked for less movement keeps the picture with someone on it
  const first = STORY ? ([["shore", "no-preference"], ["lake", "reduce"]] as const) : ([["lake", ""]] as const);
  return (
    <>
      {first.flatMap(([place, moves]) => (["night", "day"] as const).map((light) => <link key={place + light} rel="preload" as="image" type="image/avif" href={still(place, light)} media={`(prefers-color-scheme: ${light === "night" ? "dark" : "light"})${moves && ` and (prefers-reduced-motion: ${moves})`}`} fetchPriority="high" />))}
      {STORY ? <Story cards={{ squat: bones("squat", true), lunge: bones("reverse_lunge"), breath: bones("box_breath"), stand: standing() }} /> : <FirstPage />}
    </>
  );
}
