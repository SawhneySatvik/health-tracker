import type { Metadata } from "next";
import { still } from "@/field/places";
import { HomePage } from "@/screens/home/HomePage";
import en from "../../../content/words/en.json";

export const metadata: Metadata = { title: en["home.today"] };

export default function Page() {
  return (
    <>
      <link rel="preload" as="image" type="image/avif" href={still("gym", "night")} media="(prefers-color-scheme: dark)" fetchPriority="high" />
      <link rel="preload" as="image" type="image/avif" href={still("gym", "day")} media="(prefers-color-scheme: light)" fetchPriority="high" />
      <HomePage />
    </>
  );
}
