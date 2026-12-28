import { due } from "@/server/push/push.ts";

/** Sends what is due. Vercel's clock calls it once a day with the secret. */
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const GET = due;
