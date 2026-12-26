import { plates } from "@/server/plates";

export const dynamic = "force-static";

/** What the rules on the device need to put a week of meals together, with no signal too. */
export function GET() { return Response.json(plates(), { headers: { "cache-control": "public, max-age=300, stale-while-revalidate=604800" } }); }
