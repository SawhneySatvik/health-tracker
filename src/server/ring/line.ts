import "server-only";
import { Heard } from "@/ring/shapes.ts";

/** One telephone line. It says something and gives back what was heard. It gets no number, only which call it is. */
export interface Line { tell: (call: string, say: string[], end: boolean) => Promise<Heard> }

/**
 * The only line there is: a program on this same computer that plays the telephone (tests/ring.phone.mjs). Never on Vercel, and only in sample mode.
 * Nothing in Taal can reach a real telephone. A real line would need an account with a telephone company, a number the person gives, and Satvik's word.
 */
export function line(): Line | null {
  const { TAAL_TEST_RING_AT: at, TAAL_MODE, VERCEL } = process.env; if (!at || VERCEL || TAAL_MODE !== "sample") return null;
  let u: URL; try { u = new URL(at); } catch { return null; }
  if (u.protocol !== "http:" || u.hostname !== "127.0.0.1") return null;
  return { tell: async (call, say, end) => {
    const r = await fetch(`${u.origin}/say`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ call, say, end }), redirect: "error", cache: "no-store", signal: AbortSignal.timeout(8_000) });
    if (!r.ok) throw new Error("no line"); return Heard.parse(await r.json());
  } };
}
