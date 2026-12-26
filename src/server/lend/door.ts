import "server-only";
import type { z } from "zod";
import { VOICE_HEADER } from "@/lend-turn.ts";
import { Unreachable, visit, type Person, type Visit } from "@/server/account.ts";
import { failed, ours, refuse, within } from "@/server/http.ts";
import { lentOpen, type Sound } from "./lend.ts";

/** What every route here asks before anything else: is it one of our pages, is it open, and who is signed in. */
export async function door(req: Request, run: (v: Visit, person: Person) => Promise<Response>): Promise<Response> {
  try {
    if (!ours(req)) return refuse("This only answers Taal's own pages.", 403);
    if (!lentOpen()) return refuse("A voice from home isn't open yet.", 403);
    const v = visit(req), person = v && (await v.who()); if (!v || !person) return refuse("Sign in first.", 401);
    return await run(v, person);
  } catch (e) { return away(e); }
}
export const away = (e: unknown) => (e instanceof Unreachable ? Response.json({ error: e.message, why: "away" }, { status: 503, headers: { "cache-control": "private, no-store" } }) : failed(e));

/** The JSON that was sent, or null when it is anything but exactly this shape. */
export async function asked<T>(req: Request, shape: z.ZodType<T>): Promise<T | null> {
  const body = await within(req, 1_000); if (!body) return null;
  try { return shape.safeParse(JSON.parse(new TextDecoder().decode(body))).data ?? null; } catch { return null; }
}
export const soundOut = (v: Visit, s: Sound | null) => v.carry(s ? new Response(s.bytes, { headers: { "content-type": s.mime, [VOICE_HEADER]: s.voice } }) : refuse("There is no voice from home here.", 404));
