import { notFound } from "next/navigation";
import { CardPage } from "@/screens/card/CardPage";
import { SWITCHES } from "@/switches";

/** The last seven days as one picture. */
export default function Page() {
  if (!SWITCHES.card) notFound();
  return <CardPage />;
}
