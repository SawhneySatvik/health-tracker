import { notFound } from "next/navigation";
import { CheckPage } from "@/screens/check/CheckPage";
import { allSaid, isApproved } from "@/server/approved";
import { cards } from "@/server/cards";

export const dynamic = "force-dynamic";
/** Where Satvik goes through every movement and says yes or fix. The live site doesn't have it. */
export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  const said = allSaid(), all = cards();
  return <CheckPage cards={all} said={Object.fromEntries(all.flatMap((c) => (said[c.id] ? [[c.id, { say: said[c.id].say, note: said[c.id].note, old: said[c.id].say === "yes" && !isApproved(c, said) }]] : [])))} />;
}
