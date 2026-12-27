import { failed, refuse, within } from "@/server/http.ts";
import { reply } from "@/server/cowork/connector.ts";

const HEADERS = { "cache-control": "no-store" };

/** The connector for Sarvam's Cowork. Open to any agent: it only reads what Taal knows, spends no credits, and knows nobody. */
export async function POST(req: Request) {
  try {
    const body = await within(req, 20_000); if (!body) return refuse("That was too long.", 413);
    let message: unknown; try { message = JSON.parse(new TextDecoder().decode(body)); } catch { return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "That isn't JSON." } }, { status: 400, headers: HEADERS }); }
    const answer = reply(message);
    if (!answer) return new Response(null, { status: 202, headers: HEADERS });
    return Response.json(answer, { status: "error" in answer && answer.id === null ? 400 : 200, headers: HEADERS });
  } catch (e) { return failed(e); }
}
/** It has nothing to send by itself, so there is no stream to open. */
export const GET = () => new Response(null, { status: 405, headers: { ...HEADERS, allow: "POST" } });
export const DELETE = GET;
