import type { Metadata } from "next";
import { PrivacyPage } from "@/screens/plain/PrivacyPage";
import table from "../../../content/words/new/privacy.json";

const title = table["privacy.title"].en, description = table["privacy.lead"].en;
export const metadata: Metadata = { title, description, alternates: { canonical: "/privacy" }, openGraph: { title, description, url: "/privacy", images: [{ url: "/film/clock-card.jpg", width: 1200, height: 630, alt: title }] } };

export default function Page() { return <PrivacyPage />; }
