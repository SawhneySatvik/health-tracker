import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { HEAD_SCRIPT } from "@/screens/shell/head";
import { Shell } from "@/screens/shell/Shell";
import en from "../../content/words/en.json";
import { fonts } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: en["app.title"], template: `%s · ${en["app.name"]}` },
  description: en["app.about"],
  applicationName: en["app.name"],
  metadataBase: new URL("https://taal-health.vercel.app"),
  openGraph: { type: "website", siteName: en["app.name"], images: [{ url: "/film/clock-card.jpg", width: 1200, height: 630, alt: en["app.title"] }] },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#edf0ee" }, { media: "(prefers-color-scheme: dark)", color: "#090b0e" }],
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html data-scroll-behavior="smooth" lang="en" className={fonts} suppressHydrationWarning>
      <head>
        {/* Before the first paint, so neither the light nor the language flashes. */}
        <script dangerouslySetInnerHTML={{ __html: HEAD_SCRIPT }} />
      </head>
      <body><Shell>{children}</Shell></body>
    </html>
  );
}
