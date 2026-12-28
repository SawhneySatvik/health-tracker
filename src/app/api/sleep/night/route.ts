import { Answer } from "@/screens/sleep/answer.ts";
import { ours, refuse } from "@/server/http.ts";
import { googleAt } from "@/server/sleep/google.ts";
import { NEVER, off } from "@/server/sleep/routes.ts";
import { cookie, held, open } from "@/server/sleep/sealed.ts";
import { SWITCHES } from "@/switches.ts";

/** What was found at Google, said once to our own page. The note goes away with the answer. */
export async function POST(req: Request) {
  if (!SWITCHES.sleep) return off();
  if (!ours(req)) return refuse("This only answers Taal's own pages.", 403);
  const g = googleAt(process.env), found = Answer.safeParse(g && open("night", held(req, "night"), g.secret));
  return Response.json(found.success ? found.data : { is: "old" } satisfies Answer, { headers: { "cache-control": NEVER, "set-cookie": cookie(req, "night") } });
}
