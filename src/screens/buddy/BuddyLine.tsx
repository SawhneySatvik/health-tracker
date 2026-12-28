"use client";
import dynamic from "next/dynamic";
import { hushed, useBuddy } from "@/device/buddy";
import { useTaal } from "@/device/taal";
import { SWITCHES } from "@/switches";

/** Its words come only when there is somebody to say them about. */
const Near = dynamic(() => import("./Near").then((m) => m.Near), { ssr: false });
/** One quiet line on the home page: the buddy's today, and what they sent. Nothing without a buddy, an account or a signal, and nothing on a day with a danger sign. */
export function BuddyLine({ now, className }: { now: Date; className?: string }) {
  const { standing, why } = useBuddy(), { profile } = useTaal(), pair = standing?.in ? standing.pair : null;
  return !SWITCHES.buddy || why || pair?.state !== "on" || hushed(profile, now) ? null : <Near pair={pair} className={className} />;
}
