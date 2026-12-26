import { LENGTH, type LendBack } from "@/lend-turn.ts";
import { formOf, refuse, within } from "@/server/http.ts";
import { door } from "@/server/lend/door.ts";
import { callerFor, lend } from "@/server/lend/lend.ts";
import { readingOf } from "@/server/lend/ticket.ts";
import { secondsIn } from "@/voice/wav.ts";

/** Writing down what was said, then making the voice. */
export const maxDuration = 60;
const MOST = 44 + LENGTH.most * 32_000, ROOM = 8_000;

/** A form with `ticket` and `sound`, as our own recorder makes it, and nothing else. The sound is kept nowhere: not in a file, a log or the database. */
export const POST = (req: Request) => door(req, async (v, person) => {
  const body = await within(req, MOST + ROOM); if (!body) return refuse("That was too long. Read only the sentence.", 413);
  const form = await formOf(req, body), ticket = form?.get("ticket"), sound = form?.get("sound");
  if (!form || [...form.keys()].sort().join() !== "sound,ticket" || typeof ticket !== "string" || !(sound instanceof Blob)) return refuse("Send a form with `ticket` and `sound`.");
  const bytes = new Uint8Array(await sound.arrayBuffer()), seconds = secondsIn(bytes); if (seconds === null) return refuse("Only a recording made on this page can be used.", 415);
  const say = (back: LendBack) => v.answer(back), reading = readingOf(ticket, person.id);
  if (!reading) return say({ no: "old" }); if (seconds < LENGTH.least || seconds > LENGTH.most) return say({ no: "length" });
  return say(await lend(person.id, reading, { bytes, seconds }, callerFor(req, person.id)));
});
