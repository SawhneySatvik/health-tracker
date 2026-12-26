import type { Metadata } from "next";
import { Film } from "@/screens/film/Film";
import en from "../../../content/words/en.json";

const title = en["preview.film.title"], description = en["preview.film.text"];

export const metadata: Metadata = {
  title, description,
  alternates: { canonical: "/film" },
  openGraph: { type: "video.other", siteName: en["app.name"], title, description, url: "/film", images: [{ url: "/film/clock-card.jpg", width: 1200, height: 630, alt: title }], // This one address is not made whole by itself.
    videos: [{ url: "https://taal-health.vercel.app/film/clock.mp4", type: "video/mp4", width: 1920, height: 1080 }] },
  twitter: { card: "summary_large_image", title, description, images: ["/film/clock-card.jpg"] },
};

export default function Page() {
  return <Film />;
}
