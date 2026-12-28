import { due } from "@/server/ring/ring.ts";

/** Places the calls whose time it is. Nothing calls this by itself: there is no clock for it in vercel.json, and no real line behind it. */
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const GET = due;
