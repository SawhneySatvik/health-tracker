import type { Metadata } from "next";
import { EveningPage } from "@/screens/evening/EveningPage";
import en from "../../../content/words/en.json";

export const metadata: Metadata = { title: en["evening.title"] };
export default function Page() { return <EveningPage />; }
