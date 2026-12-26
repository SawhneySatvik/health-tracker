import { z } from "zod";
import { isLive, keepSaid } from "@/server/approved";
import { card } from "@/server/cards";
import { ours, refuse } from "@/server/http.ts";

const Answer = z.strictObject({ id: z.string().regex(/^[a-z0-9_]+$/).max(60), say: z.enum(["yes", "fix"]), note: z.string().trim().max(400).optional() });

/** Keeps a yes or a fix from the page that goes through every movement. The live site doesn't have it. */
export async function POST(req: Request) {
  if (isLive() || process.env.NODE_ENV === "production") return refuse("Not here.", 404);
  if (!ours(req)) return refuse("This only answers Taal's own pages.", 403);
  const read = Answer.safeParse(await req.json().catch(() => null)), c = read.success ? card(read.data.id) : null;
  if (!read.success || !c) return refuse("No such movement.", 400);
  return Response.json(keepSaid(c, read.data.say, read.data.note));
}
