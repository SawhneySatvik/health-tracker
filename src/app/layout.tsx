import type { Metadata, Viewport } from "next";
import { Eczar, Mukta } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const display = Eczar({ subsets: ["latin", "devanagari"], weight: ["500", "700", "800"], variable: "--display", display: "swap" });
const text = Mukta({ subsets: ["latin", "devanagari"], weight: ["400", "500", "700"], variable: "--text", display: "swap" });

export const metadata: Metadata = {
  title: "Resha: see what your day does to your body",
  icons: { icon: "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#0c0806"/><g fill="none" stroke-width="2.6" stroke-linecap="round"><path d="M9 6c5 6 5 14 0 20" stroke="#e4562a"/><path d="M16 5c0 7 0 15 0 22" stroke="#f2b035"/><path d="M23 6c-5 6-5 14 0 20" stroke="#e4562a"/></g></svg>') },
  description: "A health app where your body is the dashboard. Training, food, sleep and mood show up in the muscles they change. Built on Sarvam AI.",
};

export const viewport: Viewport = { themeColor: "#0c0806", width: "device-width", initialScale: 1 };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable}`}>
      <body>{children}</body>
    </html>
  );
}
