import { SAMPLES } from "@/server/coach";
import { router } from "@/server/router";

export const dynamic = "force-dynamic";
export const GET = () => Response.json({ ...router().status(), samples: SAMPLES }, { headers: { "Cache-Control": "no-store" } });
