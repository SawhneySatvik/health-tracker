import { parse } from "yaml";
import { Card } from "./card.ts";

/** Reads one card. A bad one throws, and says which field is wrong. */
export function readCard(yaml: string, file = "card"): Card {
  const read = Card.safeParse(parse(yaml));
  if (read.success) return read.data;
  throw new Error(`${file}: ${read.error.issues.map((i) => `${i.path.join(".") || "card"}: ${i.message}`).join("; ")}`);
}
