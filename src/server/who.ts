import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

// Who is signed in, for the daily minutes of talk. The account routes check that with Supabase, then leave this small signed note in a cookie.
// The routes that talk only read the note, so a turn never waits for anyone. No page script can read it, and nobody can write one without our key.

type Env = Record<string, string | undefined>;
export const PASS = "taal-pass";
/** Someone deleted, or signed out on another device, keeps their minutes for this long at most. They can read and write nothing in that time. */
export const PASS_MINUTES = 30;

/** The one-way code that stands for a person in the counts, by the same recipe as `private.code_of` in the database. */
export const codeOf = (id: string) => createHash("sha256").update(`taal:${id}`).digest("hex").slice(0, 16);
/** Made from the key only our server has, so no other secret has to be set up. */
const mark = (text: string, key: string) => createHmac("sha256", createHash("sha256").update(`taal pass ${key}`).digest()).update(text).digest("base64url");

export function passFor(id: string, env: Env, now = Date.now()): string | null {
  if (!env.SUPABASE_SECRET_KEY) return null;
  const text = `${codeOf(id)}.${now + PASS_MINUTES * 60_000}`;
  return `${text}.${mark(text, env.SUPABASE_SECRET_KEY)}`;
}
/** The code of who is signed in, or null: for nobody, for an old pass, and for one we didn't sign. */
export function signedInCode(req: Request, env: Env, now = Date.now()): string | null {
  const pass = req.headers.get("cookie")?.split(/; */).find((c) => c.startsWith(`${PASS}=`))?.slice(PASS.length + 1);
  const [, text, code, until, given] = /^(([0-9a-f]{16})\.(\d{13}))\.([\w-]{43})$/.exec(pass ?? "") ?? [];
  if (!given || !env.SUPABASE_SECRET_KEY || Number(until) <= now) return null;
  return timingSafeEqual(Buffer.from(given), Buffer.from(mark(text, env.SUPABASE_SECRET_KEY))) ? code : null;
}
