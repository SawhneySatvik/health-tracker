import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ExamplePage } from "@/screens/example/ExamplePage";
import { SWITCHES } from "@/switches";

export const metadata: Metadata = { title: "Example", robots: { index: false } };

export default function Page() { if (!SWITCHES.front) notFound(); return <ExamplePage />; }
