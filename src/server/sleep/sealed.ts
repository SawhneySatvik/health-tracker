import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

// Two small notes to ourselves that wait in the browser between two requests. Nobody can read, change or make one without our key, and each says itself when it is too old.

/** `way`: what proves on the way back that this browser left for Google. `night`: what was found, until the page asks for it. */
export type Note = "way" | "night";
/** Seconds. Ten minutes to say yes at Google, two for the page to open. */
export const LASTS: Record<Note, number> = { way: 600, night: 120 };
const nameOf = (note: Note) => `taal-sleep-${note}`;
/** Made from the secret only our server has, so no other has to be set up. */
const keyOf = (secret: string) => createHash("sha256").update(`taal sleep ${secret}`).digest();

export function seal(note: Note, what: object, secret: string, now = Date.now()): string {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", keyOf(secret), iv).setAAD(Buffer.from(note));
  const inside = Buffer.concat([c.update(JSON.stringify({ until: now + LASTS[note] * 1000, what })), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), inside]).toString("base64url");
}
/** What is in a note, or null: none, too old, changed, for something else, or not ours. */
export function open(note: Note, text: string | null, secret: string, now = Date.now()): unknown {
  try {
    const all = Buffer.from(text ?? "", "base64url"), d = createDecipheriv("aes-256-gcm", keyOf(secret), all.subarray(0, 12), { authTagLength: 16 }).setAAD(Buffer.from(note)).setAuthTag(all.subarray(12, 28));
    const { until, what } = JSON.parse(Buffer.concat([d.update(all.subarray(28)), d.final()]).toString()) as { until: number; what: unknown };
    return until > now ? what : null;
  } catch { return null; }
}

export const held = (req: Request, note: Note) => req.headers.get("cookie")?.split(/; */).find((c) => c.startsWith(`${nameOf(note)}=`))?.slice(nameOf(note).length + 1) ?? null;
/** The cookie for a note, or with no text the one that takes it away. Only our own sleep routes ever get it, and no script can read it. */
export function cookie(req: Request, note: Note, text = ""): string {
  const secure = (req.headers.get("x-forwarded-proto") ?? new URL(req.url).protocol).startsWith("https");
  // Lax, because the way back begins on Google's page and a strict cookie would stay behind.
  return `${nameOf(note)}=${text}; Path=/api/sleep; HttpOnly; SameSite=Lax; Max-Age=${text ? LASTS[note] : 0}${secure ? "; Secure" : ""}`;
}
