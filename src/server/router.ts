import "server-only";
import { createHash } from "node:crypto";
import { createRouter, FileLedger, Ledger, type Caller, type Router } from "@taal/sarvam-router";

/** Kept across hot reloads, so that the limits and the ledger are not forgotten while we work. */
const shared = globalThis as unknown as { taalRouter?: Router };

export function router(): Router {
  return (shared.taalRouter ??= createRouter({
    apiKey: process.env.SARVAM_API_KEY,
    // On Vercel several copies of the server can run, and none of them can see what the others spent.
    // Until the ledger lives in a shared database, live calls there stay off, whatever the settings say.
    mode: process.env.VERCEL || process.env.TAAL_MODE === "sample" ? "sample" : "live",
    ledger: process.env.VERCEL ? new Ledger() : new FileLedger(".ledger/ledger.json"),
    log: (line) => console.log(JSON.stringify({ at: "sarvam", ...line })),
  }));
}

/** A visitor is a one-way mark made from the address, only to share out the daily credits. */
export function callerOf(req: Request): Caller {
  const address = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  return { visitor: createHash("sha256").update(`taal:${address}`).digest("hex").slice(0, 16) };
}
