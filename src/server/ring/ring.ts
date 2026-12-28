import "server-only";
import type { z } from "zod";
import type { Language } from "@/buddy/shapes.ts";
import { first, next } from "@/ring/call.ts";
import { RingAsk, RingStanding, type Heard } from "@/ring/shapes.ts";
import { door, mayRun, no, read, say, server, signedIn, type Here } from "@/server/buddy/door.ts";
import { SWITCHES } from "@/switches.ts";
import type { Ask } from "@taal/store/limits";
import { line, type Line } from "./line.ts";

// The reminder call. When one may go out, and that it goes out once, is decided in the database: supabase/migrations/20261228400000_ring.sql.

const now = async (ask: Here["ask"]) => say(RingStanding.parse({ open: line() !== null, ...(await ask<object>("ring_look")) }));
export const look = door(SWITCHES.ring, (req) => signedIn(req, ({ ask }) => now(ask)));
export const tell = door(SWITCHES.ring, async (req) => {
  const a = await read(req, RingAsk); if (a instanceof Response) return a;
  if (a.do === "on" && (a.at < "08:00" || a.at >= "21:00")) return no("night");
  if (a.do === "on" && !line()) return no("closed");
  return signedIn(req, async ({ ask }) => {
    if (a.do === "on") await ask("ring_on", { at: a.at, zone: a.zone, language: a.language }); else await ask(a.do === "off" ? "ring_off" : "ring_spare");
    return now(ask);
  });
});

type How = "talked" | "not_today" | "stop" | "no_answer" | "lost";
/** One call from hello to goodbye. How it ended is written down before the last words are said: "I won't call again" has to be true by then. */
async function talk(l: Line, ask: Ask, call: string, language: z.infer<typeof Language>): Promise<How> {
  const done = async (how: How) => { await ask("ring_done", { call, how }); return how; };
  let turn = first(language), heard: Heard;
  try { heard = await l.tell(call, turn.say, false); } catch { return done("lost"); }
  if (heard.answered === false) return done("no_answer");
  for (let missed = 0; ; missed++) {
    turn = next(heard, language, missed);
    if (turn.how) { try { return await done(turn.how); } finally { await l.tell(call, turn.say, true).catch(() => {}); } }
    // Hung up in the middle, or the line broke. Nothing was refused, and today's call is over.
    try { heard = await l.tell(call, turn.say, false); } catch { return done("talked"); }
  }
}

/** Everybody whose time it is, by whoever holds the secret and calls this every minute. It says how many, and never whom. */
export async function due(req: Request): Promise<Response> {
  if (!SWITCHES.ring) return say({ error: "Not here." }, 404);
  if (!mayRun(req)) return say({ error: "Not for you." }, 401);
  const ask = server(), l = line(); if (!ask || !l) return no("closed");
  try {
    const all = (await ask("ring_due", {})) as { call: string; language: z.infer<typeof Language> }[];
    // One that fails here has no end in the database, and that ends the calls. Nobody is called again because of our mistake.
    const how = (await Promise.allSettled(all.map((c) => talk(l, ask, c.call, c.language)))).map((r) => (r.status === "fulfilled" ? r.value : "broken"));
    return say({ calls: how.length, ...Object.fromEntries([...new Set(how)].map((h) => [h, how.filter((x) => x === h).length])) });
  } catch { return no("away"); }
}
