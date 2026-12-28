import type { Answer } from "@/screens/sleep/answer.ts";
import { googleAt, isWay, readOnce, same } from "@/server/sleep/google.ts";
import { backTo, off, onward } from "@/server/sleep/routes.ts";
import { cookie, held, open, seal } from "@/server/sleep/sealed.ts";
import { SWITCHES } from "@/switches.ts";

/** Asking for a token, two tries at reading and two at giving the permission back, all at their slowest. */
export const maxDuration = 30;

/** Back from Google, with a code or a no. Whatever happens, the browser goes on to a clean address, and this answer is worth nothing a second time. */
export async function GET(req: Request) {
  if (!SWITCHES.sleep) return off();
  const g = googleAt(process.env); if (!g) return onward("/sleep", cookie(req, "way"));
  const way = open("way", held(req, "way"), g.secret), said = new URL(req.url).searchParams, code = said.get("code"), no = said.get("error");
  const found = async (): Promise<Answer> => {
    // With a code the person has said yes at Google, and here there is nothing to give it back with. So they are told.
    const left = code && !no ? { left: true as const } : {};
    // No note any more: ten minutes went by, or this very address was opened before.
    if (!isWay(way)) return { is: "old", ...left };
    if (!same(said.get("state") ?? "", way.state)) return { is: "wrong", ...left };
    return code && !no ? readOnce(g, code, way, backTo(req)) : { is: no === "access_denied" ? "said_no" : "away" };
  };
  // The night waits in a sealed cookie for two minutes: an address stays in the history and in logs, and a page may be kept on the device by its own helper.
  return onward("/sleep?back", cookie(req, "way"), cookie(req, "night", seal("night", await found(), g.secret)));
}
