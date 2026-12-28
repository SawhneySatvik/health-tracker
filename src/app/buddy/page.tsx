import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BuddyPage } from "@/screens/buddy/BuddyPage";
import { SWITCHES } from "@/switches";
import words from "../../../content/words/new/buddy.json";

export const metadata: Metadata = { title: words["buddy.title"].en };
export default function Page() {
  if (!SWITCHES.buddy) notFound();
  return <BuddyPage />;
}
