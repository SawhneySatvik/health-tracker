import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WithPage } from "@/screens/buddy/WithPage";
import { SWITCHES } from "@/switches";
import en from "../../../content/words/en.json";
import words from "../../../content/words/new/buddy.json";

const title = words["with.head"].en, description = words["with.about"].en;
/** What a chat shows beside the link says no name. No search engine keeps the page, and no page after it learns where somebody came from. */
export const metadata: Metadata = {
  title, description, robots: { index: false, follow: false }, referrer: "no-referrer",
  openGraph: { type: "website", siteName: en["app.name"], title, description, images: [{ url: "/film/clock-card.jpg", width: 1200, height: 630, alt: en["app.title"] }] },
};
export default function Page() {
  if (!SWITCHES.buddy) notFound();
  return <WithPage />;
}
