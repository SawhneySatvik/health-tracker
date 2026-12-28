import "server-only";
import type { z } from "zod";
import { PushAsk, PushOpen, PushStanding, PushWith, PushWithAsk, type Address, type Why } from "@/buddy/shapes.ts";
import { codeOf, door, mayRun, no, read, say, server, signedIn } from "@/server/buddy/door.ts";
import { SWITCHES } from "@/switches.ts";
import { isPlace } from "./places.ts";
import { keys, onTime, round } from "./send.ts";

// Notifications. A device asks for them with the person's own token, or with the buddy's link. What goes out, and when, is decided in the database: supabase/migrations/20261228200000_push.sql.

/** The key a browser needs to ask its push service for an address. It is public. */
export const open = door(SWITCHES.push, async () => { const k = server() && keys(); return say(PushOpen.parse({ key: k ? k.publicKey : null, on_time: onTime() })); });

/** An address as the database takes it. */
const flat = ({ endpoint, keys: { p256dh, auth } }: Address) => ({ endpoint, p256dh, auth });
const atNight = (at: string) => at < "08:00" || at >= "21:00";

export const tell = door(SWITCHES.push, async (req) => {
  const a = await read(req, PushAsk); if (a instanceof Response) return a;
  if (a.do === "on" && !isPlace(a.address.endpoint)) return no("place");
  if (a.do === "on" && !keys()) return no("closed");
  if (a.do === "times" && a.workout && atNight(a.workout.at)) return no("night");
  return signedIn(req, async ({ ask }) => {
    const now = async (endpoint: string | null) => say(PushStanding.parse(await ask<z.infer<typeof PushStanding>>("push_look", { endpoint })));
    switch (a.do) {
      case "look": return now(a.endpoint ?? null);
      case "on": await ask("push_on", { ...flat(a.address), kinds: [...new Set(a.kinds)], language: a.language, zone: a.zone }); return now(a.address.endpoint);
      case "off": await ask("push_off", { endpoint: a.endpoint }); return now(a.endpoint);
      case "times": await ask("push_times", { workout: a.workout, medicine: a.medicine }); return now(null);
      case "days": await ask("push_days", { days: a.days }); return now(null);
      case "hold": await ask("push_hold", { how: a.how }); return now(null);
    }
  });
});

/** With the link only. Like everything about a link it never looks at who is signed in. */
export const withLink = door(SWITCHES.push && SWITCHES.buddy, async (req) => {
  const a = await read(req, PushWithAsk); if (a instanceof Response) return a;
  if (a.do === "on" && !isPlace(a.address.endpoint)) return no("place");
  const ask = server(); if (!ask || (a.do === "on" && !keys())) return no("closed");
  const link = codeOf(a.token);
  const said = (await (a.do === "on" ? ask("link_push_on", { link, ...flat(a.address), kinds: [...new Set(a.kinds)], language: a.language, zone: a.zone })
    : ask("link_push", { link, endpoint: a.endpoint ?? null, off: a.do === "off" }))) as { no?: Why } | null;
  return !said ? no("nothing") : said.no ? no(said.no) : say(PushWith.parse(said));
});

/** What is due, sent by whoever holds the secret: Vercel once a day, or something that calls every minute. It says how many, and never to whom. */
export async function due(req: Request): Promise<Response> {
  if (!SWITCHES.push) return say({ error: "Not here." }, 404);
  if (!mayRun(req)) return say({ error: "Not for you." }, 401);
  const ask = server(), k = keys(); if (!ask || !k) return no("closed");
  try { return say(await round(ask, k)); } catch { return no("away"); }
}
