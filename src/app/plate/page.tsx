import type { Metadata } from "next";
import { PlatePage } from "@/screens/plate/PlatePage";
import en from "../../../content/words/en.json";

export const metadata: Metadata = { title: en["plate.title"] };
export default function Page() { return <PlatePage />; }
