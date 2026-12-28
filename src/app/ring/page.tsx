import { notFound } from "next/navigation";
import { RingPage } from "@/screens/ring/RingPage";
import { SWITCHES } from "@/switches";

/** A reminder by telephone: how it would go, and the yes for it. */
export default function Page() {
  if (!SWITCHES.ring) notFound();
  return <RingPage />;
}
