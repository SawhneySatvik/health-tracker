import type { Metadata } from "next";
import { Film } from "@/screens/film/Film";
import en from "../../../content/words/en.json";
import film from "../../../content/words/new/film.json";

const title = film["film.name"].en, description = film["film.text"].en;

export const metadata: Metadata = {
  title, description,
  alternates: { canonical: "/film" },
  openGraph: { type: "video.other", siteName: en["app.name"], title, description, url: "/film", images: [{ url: "/card.jpg", width: 1200, height: 630, alt: en["app.title"] }], // This one address is not made whole by itself.
    videos: [{ url: "https://taal-health.vercel.app/film/same-beat.mp4", type: "video/mp4", width: 1920, height: 1080 }] },
  twitter: { card: "summary_large_image", title, description, images: ["/card.jpg"] },
};

export default function Page() {
  return <Film />;
}
