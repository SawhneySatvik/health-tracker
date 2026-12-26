import { notFound } from "next/navigation";
import { card, ids } from "@/server/cards";
import { Bench } from "@/stage/Bench";

/** Every movement there is, on the live body. For checking, not for people. The live site doesn't have it. */
export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return <Bench cards={ids().map((id) => card(id)!)} />;
}
