import type { Metadata } from "next";
import { LibraryPage } from "@/screens/move/LibraryPage";
import en from "../../../content/words/en.json";

export const metadata: Metadata = { title: en["move.all"] };
export default function Page() { return <LibraryPage />; }
