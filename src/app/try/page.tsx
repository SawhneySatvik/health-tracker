import type { Card, Language } from "@taal/cards";
import { TryPage } from "@/screens/try/TryPage";
import { card } from "@/server/cards";

/** The squat, and every movement the coach may change it to, in the languages the coach can teach in by itself. */
function cards(): Partial<Record<Language, Record<string, Card>>> {
  const first = card("squat")!, all = ["squat", ...[...first.easier, ...first.harder, ...first.swap].map((c) => c.to)];
  return Object.fromEntries((["en", "hi"] as const).map((l) => [l, Object.fromEntries(all.flatMap((id) => { const c = card(id, l); return c ? [[id, c]] : []; }))]));
}

export default function Page() {
  return <TryPage cards={cards()} />;
}
