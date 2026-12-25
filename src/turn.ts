import { Command, Language, Order } from "@taal/cards";
import { z } from "zod";

/**
 * One turn with the coach, as lines of JSON. Shared by the server that sends them and the page that reads them.
 * Before the danger check has passed, only `heard`, `hold` and `danger` may be sent.
 */
export const TurnEvent = z.discriminatedUnion("is", [
  z.strictObject({ is: z.literal("heard"), words: z.string(), language: Language }),
  z.strictObject({ is: z.literal("hold") }),
  z.strictObject({ is: z.literal("command"), command: Command }),
  z.strictObject({ is: z.literal("do"), order: Order }),
  z.strictObject({ is: z.literal("say"), n: z.number().int(), words: z.string() }),
  z.strictObject({ is: z.literal("sound"), n: z.number().int(), mime: z.string(), base64: z.string() }),
  z.strictObject({ is: z.literal("danger"), sign: z.string(), words: z.string(), call: z.array(z.strictObject({ name: z.string(), number: z.string() })) }),
  z.strictObject({ is: z.literal("resting"), why: z.enum(["visitor", "day", "all"]) }),
  /** It couldn't answer in time, or the words made no sense. The body stays held. */
  z.strictObject({ is: z.literal("lost"), why: z.enum(["slow", "unclear", "down"]), words: z.string() }),
  z.strictObject({ is: z.literal("end"), ms: z.strictObject({ heard: z.number(), first_sound: z.number(), all: z.number() }), credits: z.number() }),
]);
export type TurnEvent = z.infer<typeof TurnEvent>;
