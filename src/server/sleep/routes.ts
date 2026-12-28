import "server-only";
import { siteOf } from "@/server/account.ts";

/** The one address Google may send people back to. It has to be on the list in Google's console, letter for letter. */
export const backTo = (req: Request) => `${siteOf(req)}/api/sleep/back`;
export const NEVER = "private, no-store";
export const off = () => new Response(null, { status: 404 });
/** On to another address, with what the browser is to hold or let go. */
export function onward(location: string, ...cookies: string[]): Response {
  const r = new Response(null, { status: 303, headers: { location, "cache-control": NEVER, "referrer-policy": "no-referrer" } });
  for (const c of cookies) r.headers.append("set-cookie", c);
  return r;
}
