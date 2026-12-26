import type { Metadata } from "next";
import { SetupPage } from "@/screens/setup/SetupPage";
import en from "../../../content/words/en.json";

export const metadata: Metadata = { title: en["setup.title"] };
export default function Page() { return <SetupPage />; }
