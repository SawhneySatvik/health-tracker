import type { Metadata } from "next";
import { FeaturesPage } from "@/screens/plain/FeaturesPage";
import { counts } from "@/server/plain";
import table from "../../../content/words/new/features.json";

const title = table["features.title"].en, description = table["features.lead"].en;
export const metadata: Metadata = { title, description, alternates: { canonical: "/features" }, openGraph: { title, description, url: "/features", images: [{ url: "/film/clock-card.jpg", width: 1200, height: 630, alt: title }] } };

export default function Page() { return <FeaturesPage counts={counts()} />; }
