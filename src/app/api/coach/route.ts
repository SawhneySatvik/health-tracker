import { answer, ROLES, type Role } from "@/server/coach";
import { failed, refuse } from "@/server/http";
import { callerOf } from "@/server/router";

export const maxDuration = 60;

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { text?: unknown; role?: unknown } | null;
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  if (!text || text.length > 600) return refuse("Say something between 1 and 600 characters.");
  const role = body?.role ?? "trainer";
  if (!ROLES.includes(role as Role)) return refuse("There is no such coach.");
  try { return Response.json(await answer(text, role as Role, callerOf(req)), { headers: { "Cache-Control": "no-store" } }); }
  catch (e) { return failed(e); }
}
