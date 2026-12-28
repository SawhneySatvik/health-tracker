import type { Metadata } from "next";
import { SafetyPage } from "@/screens/plain/SafetyPage";
import table from "../../../content/words/new/safety.json";

const title = table["safety.title"].en, description = table["safety.lead"].en;
export const metadata: Metadata = { title, description, alternates: { canonical: "/safety" }, openGraph: { title, description, url: "/safety", images: [{ url: "/film/clock-card.jpg", width: 1200, height: 630, alt: title }] } };

export default function Page() { return <SafetyPage />; }
