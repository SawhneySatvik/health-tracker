import { notFound } from "next/navigation";
import { PartsPage } from "@/screens/parts/PartsPage";

/** Every part on one page, to look at while building. The live site doesn't have it. */
export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return <PartsPage />;
}
