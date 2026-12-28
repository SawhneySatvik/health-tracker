import { open, tell } from "@/server/push/push.ts";

/** Notifications for whoever is signed in: whether there are any, and what this device wants to hear. */
export const GET = open;
export const POST = tell;
