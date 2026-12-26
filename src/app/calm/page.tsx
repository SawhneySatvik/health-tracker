import type { Metadata } from "next";
import { CalmPage } from "@/screens/calm/CalmPage";
import en from "../../../content/words/en.json";

export const metadata: Metadata = { title: en["calm.title"] };
export default function Page() { return <CalmPage />; }
