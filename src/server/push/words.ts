import "server-only";
import type { z } from "zod";
import type { Kind, Language, Notice, Nudge } from "@/buddy/shapes.ts";
import nudges from "../../../content/words/new/nudges.json";
import words from "../../../content/words/new/push.json";

/** What the database gives for one notification. The first six say where it goes, and none of them is ever written down. */
export interface Message { address: string; endpoint: string; p256dh: string; auth: string; key: string; seconds: number; kind: Kind; language: z.infer<typeof Language>; link: boolean; name: string | null; what: Nudge | null }

/** Where a tap leads. Whoever has only the link has only one page, and it keeps the link itself. */
const PAGE: Record<Kind, string> = { nudge: "/buddy", quiet: "/buddy", workout: "/move", medicine: "/home", back: "/home" };

/**
 * What a lock screen shows, in the receiver's language. Never what a medicine is, never what a workout holds, and nothing about anybody but a first name.
 * One with the same `tag` takes the place of the one before, so three nudges don't stack up.
 */
export function notice(m: Pick<Message, "kind" | "language" | "link" | "name" | "what">): Notice {
  const nudge = m.kind === "nudge" ? nudges[`nudge.${m.what ?? "here"}`][m.language] : "", line = words[`push.${m.kind}`][m.language];
  // A buddy may leave their name out. Then the line stands alone. Filled in one go, so that a name with a blank in it stays a name.
  const body = m.kind === "nudge" && !m.name ? nudge : line.replace(/\{(name|nudge)\}/g, (_, b: string) => (b === "name" ? (m.name ?? "") : nudge));
  return { title: "Taal", body, tag: `taal-${m.kind}`, url: m.link ? "/with" : PAGE[m.kind], language: m.language };
}
