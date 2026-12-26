import type { Metadata } from "next";
import { WeekPage } from "@/screens/week/WeekPage";
import en from "../../../content/words/en.json";

export const metadata: Metadata = { title: en["week.title"] };
export default function Page() { return <WeekPage />; }
