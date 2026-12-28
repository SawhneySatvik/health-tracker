import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { SleepPage } from "@/screens/sleep/SleepPage";
import { googleAt } from "@/server/sleep/google";
import { SWITCHES } from "@/switches";
import words from "../../../content/words/new/sleep.json";

export const metadata: Metadata = { title: words["sleep.title"].en };
export default async function Page() {
  if (!SWITCHES.sleep) notFound();
  // Whether Google can be asked is in this server's settings, not in the build.
  await connection();
  return <SleepPage open={googleAt(process.env) !== null} />;
}
