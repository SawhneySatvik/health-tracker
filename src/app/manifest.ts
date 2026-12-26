import type { MetadataRoute } from "next";
import { PREVIEW } from "@/screens/shell/preview";
import en from "../../content/words/en.json";

/** So that Taal can be put on the home screen and open like any other app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: en["app.name"], short_name: en["app.name"], description: en["app.about"], start_url: PREVIEW ? "/" : "/home", scope: "/", display: "standalone",
    background_color: "#090b0e", theme_color: "#090b0e",
    icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }],
  };
}
