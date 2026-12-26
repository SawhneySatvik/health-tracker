import type { Metadata } from "next";
import { OpenMoves } from "@/screens/move/OpenMoves";
import { OPEN_MOVES } from "@/screens/shell/preview";
import { lesson } from "@/server/lesson";
import en from "../../../content/words/en.json";

export const metadata: Metadata = { title: en["move.all"] };
export default function Page() {
  const all = OPEN_MOVES.map((m) => lesson(m)), of = (l: "en" | "hi") => Object.fromEntries(all.flatMap((c, i) => { const card = c[l]?.[OPEN_MOVES[i]]; return card ? [[card.id, card]] : []; }));
  return <OpenMoves cards={{ en: of("en"), hi: of("hi") }} moves={OPEN_MOVES} />;
}
