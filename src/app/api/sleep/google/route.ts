import { cookie, seal } from "@/server/sleep/sealed.ts";
import { askAddress, googleAt, newWay } from "@/server/sleep/google.ts";
import { backTo, off, onward } from "@/server/sleep/routes.ts";
import { ours } from "@/server/http.ts";
import { SWITCHES } from "@/switches.ts";

/** Off to Google, from the tap under our own notice. A plain address and not a form: the built site lets a form send nobody to another site. */
export async function GET(req: Request) {
  if (!SWITCHES.sleep) return off();
  const g = googleAt(process.env);
  // Someone who comes from anywhere but our page hasn't read what would be read.
  if (!g || !ours(req) || req.headers.get("sec-fetch-site") === "none") return onward("/sleep");
  const way = newWay();
  return onward(askAddress(g, way, backTo(req)), cookie(req, "way", seal("way", way, g.secret)), cookie(req, "night"));
}
