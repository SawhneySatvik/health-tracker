import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SightPage } from "@/screens/sight/SightPage";
import { SWITCHES } from "@/switches";
import words from "../../../content/words/new/camera.json";

/** For trying the camera. The page of what you can do leads here once it watches more than the squat. Search engines are asked to stay away. */
export const metadata: Metadata = { title: words["camera.start"].en, robots: { index: false, follow: false } };
export default function Page() {
  if (!SWITCHES.camera) notFound();
  return <SightPage />;
}
