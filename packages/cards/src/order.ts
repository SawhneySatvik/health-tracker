import { z } from "zod";
import type { Card } from "./card.ts";
import { Style, View } from "./words.ts";

/** Everything the coach can ask of the body. Each name in it must be on the card in play. */
export const Order = z.discriminatedUnion("do", [
  z.strictObject({ do: z.literal("show"), moment: z.string(), view: View.optional(), speed: z.enum(["normal", "slow"]).optional(), loop: z.enum(["moment", "whole"]).optional(), light: z.string().optional() }),
  z.strictObject({ do: z.literal("show_mistake"), id: z.string() }),
  z.strictObject({ do: z.literal("explain"), moment: z.string(), style: Style }),
  z.strictObject({ do: z.literal("ask"), check: z.string() }),
  z.strictObject({ do: z.literal("change"), to: z.string(), why: z.string() }),
  z.strictObject({ do: z.literal("nudge"), what: z.enum(["lower", "higher", "wider", "narrower"]) }),
  z.strictObject({ do: z.literal("pace"), to: z.enum(["slower", "faster"]) }),
  z.strictObject({ do: z.literal("hold") }),
  z.strictObject({ do: z.literal("carry_on") }),
  z.strictObject({ do: z.literal("stop_for_safety"), sign: z.string() }),
]);
export type Order = z.infer<typeof Order>;

/** Said or tapped. No model. Counts only when it is the whole sentence. */
export const COMMANDS = ["stop", "wait", "carry_on", "again", "slower", "faster", "other_side", "from_the_side", "from_the_front", "next", "skip", "how_many_left", "done", "louder", "quieter"] as const;
export const Command = z.enum(COMMANDS);
export type Command = z.infer<typeof Command>;

/** The parts of the body a light can fall on. Muscles from the card are allowed too. */
export const LIGHTS = ["left_leg", "right_leg", "left_arm", "right_arm", "left_foot", "right_foot", "feet", "knees", "hips", "back", "belly", "chest", "shoulders", "neck", "head", "hands", "elbows", "wrists"] as const;

export type Checked = { ok: true; order: Order } | { ok: false; allowed: string[] };

/** Refuses any name that isn't on the card, and says what is allowed. */
export function check(order: unknown, card: Card): Checked {
  const read = Order.safeParse(order);
  if (!read.success) return { ok: false, allowed: Order.options.map((o) => o.shape.do.value) };
  const o = read.data;
  const among = (name: string, allowed: string[]): Checked => (allowed.includes(name) ? { ok: true, order: o } : { ok: false, allowed });
  const moments = card.moments.map((m) => m.id);
  switch (o.do) {
    case "show": {
      const at = among(o.moment, moments);
      if (!at.ok || !o.light) return at;
      return among(o.light, [...new Set([...LIGHTS, ...card.moments.flatMap((m) => [...m.muscles.main, ...m.muscles.help])])]);
    }
    case "show_mistake": return among(o.id, card.mistakes.map((m) => m.id));
    case "explain": {
      const at = among(o.moment, moments);
      return at.ok ? among(o.style, Object.keys(card.say[o.moment] ?? {})) : at;
    }
    case "ask": return among(o.check, card.checks.map((c) => c.id));
    case "change": return among(o.to, [...card.easier, ...card.harder, ...card.swap].map((c) => c.to));
    default: return { ok: true, order: o };
  }
}
