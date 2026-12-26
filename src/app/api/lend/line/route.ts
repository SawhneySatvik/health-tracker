import { LineAsk } from "@/lend-turn.ts";
import { refuse } from "@/server/http.ts";
import { asked, door, soundOut } from "@/server/lend/door.ts";
import { callerFor, sayLine } from "@/server/lend/lend.ts";

export const maxDuration = 30;
/** One of the few lines, by its name, in the voice that was lent to whoever is signed in. No words can be sent here, and no voice can be named. */
export const POST = (req: Request) => door(req, async (v, person) => {
  const a = await asked(req, LineAsk); if (!a) return refuse("That isn't one of the lines.");
  return soundOut(v, await sayLine(person.id, a.line, a.language, callerFor(req, person.id)));
});
