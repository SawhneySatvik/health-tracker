import type { Metadata } from "next";
import { MealsPage } from "@/screens/meals/MealsPage";
import en from "../../../content/words/en.json";

export const metadata: Metadata = { title: en["meals.title"] };
export default function Page() { return <MealsPage />; }
