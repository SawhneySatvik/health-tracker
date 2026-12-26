import { WhoseAsk } from "@/lend-turn.ts";
import { refuse } from "@/server/http.ts";
import { asked, door, soundOut } from "@/server/lend/door.ts";
import { callerFor, sayWhose } from "@/server/lend/lend.ts";

export const maxDuration = 30;
/** The coach says whose voice comes next. It is heard before the lent voice, the first time in a workout. */
export const POST = (req: Request) => door(req, async (v, person) => {
  const a = await asked(req, WhoseAsk); if (!a) return refuse("That request isn't in the right shape.");
  return soundOut(v, await sayWhose(person.id, a.language, callerFor(req, person.id)));
});
