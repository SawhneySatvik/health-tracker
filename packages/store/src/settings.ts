import { Language } from "@taal/cards";
import { z } from "zod";

const part = z.number().min(0).max(1);
/** What someone picked for their figure. The same fields as `Person` in the body package, which this one may not import. */
export const Body = z.strictObject({
  shape: z.enum(["woman", "man"]), height_cm: z.number().min(100).max(250), build: part, muscle: part, curves: part,
  skin: z.string().max(40), hair: z.string().max(40), wear: z.string().max(40),
});
export type Body = z.infer<typeof Body>;

export const Settings = z.strictObject({ language: Language, look: z.enum(["auto", "day", "night"]), body: Body.nullable() });
export type Settings = z.infer<typeof Settings>;
/** Before anyone has chosen anything. */
export const USUAL: Settings = { language: "en", look: "auto", body: null };
