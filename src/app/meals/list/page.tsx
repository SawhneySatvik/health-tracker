import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ShopPage } from "@/screens/meals/ShopPage";
import { SWITCHES } from "@/switches";
import table from "../../../../content/words/new/meals.json";

export const metadata: Metadata = { title: table["list.title"].en };
export default function Page() { if (!SWITCHES.meals) notFound(); return <ShopPage />; }
