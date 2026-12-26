import type { Metadata } from "next";
import { WorkoutPage } from "@/screens/move/WorkoutPage";
import en from "../../../../content/words/en.json";

export const metadata: Metadata = { title: en["move.start"] };
export default function Page() { return <WorkoutPage />; }
