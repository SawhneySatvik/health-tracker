import "server-only";
import { Room, TogetherAsk, TogetherWithAsk, type Why } from "@/buddy/shapes.ts";
import { codeOf, door, no, read, say, server, signedIn } from "@/server/buddy/door.ts";
import { SWITCHES } from "@/switches.ts";

// You and your buddy, the same three minutes. Only "still here", "ready" and "gone" come in, and only times go out. The clock is the database's: supabase/migrations/20261228300000_together.sql.

const on = SWITCHES.together && SWITCHES.buddy;
const answer = (said: { no?: Why } | null) => (!said ? no("nothing") : said.no ? no(said.no) : say(Room.parse(said)));

export const step = door(on, async (req) => {
  const a = await read(req, TogetherAsk, 500); if (a instanceof Response) return a;
  return signedIn(req, async ({ ask }) => answer(await ask("move_together", { step: a.do })));
});
/** With the link only. It never looks at who is signed in. */
export const withLink = door(on, async (req) => {
  const a = await read(req, TogetherWithAsk, 500); if (a instanceof Response) return a;
  const ask = server(); if (!ask) return no("closed");
  return answer((await ask("link_together", { link: codeOf(a.token), step: a.do })) as { no?: Why } | null);
});
