import type { Metadata } from "next";
import { AboutPage } from "@/screens/plain/AboutPage";
import { counts } from "@/server/plain";
import table from "../../../content/words/new/about.json";

const title = table["about.title"].en, description = table["about.lead"].en;
export const metadata: Metadata = { title, description, alternates: { canonical: "/about" }, openGraph: { title, description, url: "/about", images: [{ url: "/film/clock-card.jpg", width: 1200, height: 630, alt: title }] } };

export default function Page() { return <AboutPage counts={counts()} />; }
