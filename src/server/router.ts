import "server-only";
import { createHmac } from "node:crypto";
import { capsFrom, createRouter, FileBudget, MemoryBudget, MemoryLimits, RouterError, type Caller, type Options, type Router } from "@taal/sarvam-router";
import { sharedLimits } from "@taal/store/limits";
import { database } from "./db.ts";
import { signedInCode } from "./who.ts";

type Env = Record<string, string | undefined>;
const deployed = (env: Env) => Boolean(env.VERCEL);

/** Kept across hot reloads, so that the limits and the money are not forgotten while we work. */
const shared = globalThis as unknown as { taalRouter?: Router };

export function settings(env: Env): Options {
  const caps = capsFrom(env);
  // On the live site several copies of the server can run, and none can see what the others spent.
  // So live talk rests there until the budget and the rate limits live in the database, and we have said "live". It never turns into samples.
  if (deployed(env)) {
    const ask = env.TAAL_MODE === "live" && env.SARVAM_API_KEY ? database(env) : null;
    if (!ask) return { mode: "resting", budget: new MemoryBudget(caps) };
    const sizes = new MemoryLimits(), shared = sharedLimits({ ask, caps, refuse: (limit) => new RouterError("cap_reached", "A limit on live talk was reached.", { limit }), bucket: (l) => sizes.size(l as Parameters<MemoryLimits["size"]>[0]) });
    return { apiKey: env.SARVAM_API_KEY, mode: "live", budget: shared, limits: shared };
  }
  const sample = !env.SARVAM_API_KEY || env.TAAL_MODE === "sample";
  return {
    apiKey: env.SARVAM_API_KEY,
    mode: sample ? "sample" : "live",
    budget: sample ? new MemoryBudget(caps) : new FileBudget(".ledger/ledger.json", caps),
    // For whole-app tests in a browser, against the stand-in. Only works on our own machine, and only with samples.
    allowFakeSafety: sample && env.TAAL_TEST_FAKE_SAFETY === "yes",
  };
}

export const router = (): Router => (shared.taalRouter ??= createRouter({ ...settings(process.env), log: (line) => console.log(JSON.stringify({ at: "sarvam", ...line })) }));

/** For tests: puts another router in place. Called with nothing, the next `router()` is a fresh real one. */
export function replaceRouter(other?: Router) { shared.taalRouter = other; }

/** One home has a whole block of the newer, longer addresses, so only its first half counts. Otherwise one person could be a new visitor with each call. */
const homeOf = (address: string) => (address.includes(":") && !address.includes(".") ? address.split("::")[0].split(":").slice(0, 4).join(":") : address);
/**
 * A visitor is a mark made from the address, only to share out the daily limits. Our own machine spends from the building purse.
 * It is made with our secret and the date, so nobody can find the address by trying them all, and nobody can be followed from one day to the next.
 * Someone signed in counts as themselves instead, by a one-way code, wherever they are: they have more minutes, and one device's use counts on the other.
 */
export function callerOf(req: Request, now = new Date()): Caller {
  const purse = deployed(process.env) ? "public" : "building", code = signedInCode(req, process.env, +now);
  if (code) return { visitor: code, signedIn: true, purse };
  const address = homeOf(req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local"), day = now.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  return { visitor: createHmac("sha256", process.env.SARVAM_API_KEY || "taal").update(`${day} ${address}`).digest("hex").slice(0, 16), purse };
}
