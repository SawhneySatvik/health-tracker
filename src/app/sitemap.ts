import type { MetadataRoute } from "next";
import { OPEN_MOVES, openHref } from "@/screens/shell/preview";
import { SWITCHES } from "@/switches";

/** What someone can read or try without having told Taal anything. */
export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/features", "/safety", "/privacy", "/about", ...OPEN_MOVES.map(openHref), ...(SWITCHES.front ? ["/example"] : []), ...(SWITCHES.tour ? ["/demo"] : []), "/setup", "/move", "/pain", "/calm", "/doctor", "/film", "/credits"].map((path) => ({ url: `https://taal-health.vercel.app${path === "/" ? "" : path}` }));
}
