import { look, tell } from "@/server/ring/ring.ts";

/** The reminder call for whoever is signed in: when, or none. */
export const GET = look;
export const POST = tell;
