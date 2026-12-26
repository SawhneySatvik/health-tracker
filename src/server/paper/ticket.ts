import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { callerOf } from "@/server/router.ts";

/** Papers are read in seconds. After this the ticket is worth nothing. */
const LASTS = 30 * 60_000;
/** Without a key nothing real is ever read, so then a secret that lives as long as the server is enough. */
const shared = globalThis as unknown as { taalPaperSecret?: string };
const secret = () => process.env.SARVAM_API_KEY || (shared.taalPaperSecret ??= randomBytes(32).toString("hex"));
const sign = (body: string, visitor: string) => createHmac("sha256", secret()).update(`paper\n${visitor}\n${body}`).digest("base64url");

/** The job's number, tied to the visitor who sent the photo. */
export function ticketFor(job: string, req: Request, now = new Date()): string {
  const body = Buffer.from(JSON.stringify([job, +now])).toString("base64url");
  return `${body}.${sign(body, callerOf(req, now).visitor)}`;
}
/** The job's number, or null for a ticket that is changed, old or somebody else's. A visitor's mark changes at midnight, so it is worked out for the moment the ticket was made. */
export function jobOf(ticket: string, req: Request, now = new Date()): string | null {
  const [body, mark, more] = ticket.split("."); if (!body || !mark || more !== undefined) return null;
  let read: unknown; try { read = JSON.parse(Buffer.from(body, "base64url").toString("utf8")); } catch { return null; }
  const [job, at] = Array.isArray(read) ? (read as unknown[]) : []; if (typeof job !== "string" || !job || typeof at !== "number" || !(+now - at >= 0 && +now - at < LASTS)) return null;
  const own = Buffer.from(sign(body, callerOf(req, new Date(at)).visitor)), theirs = Buffer.from(mark);
  return own.length === theirs.length && timingSafeEqual(own, theirs) ? job : null;
}
