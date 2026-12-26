import { Soon } from "@/screens/soon/Soon";
import { TryPage } from "@/screens/try/TryPage";
import { lesson } from "@/server/lesson";

export default function Page() {
  const cards = lesson("squat");
  return cards.en?.squat ? <TryPage cards={cards} /> : <Soon page="try" />;
}
