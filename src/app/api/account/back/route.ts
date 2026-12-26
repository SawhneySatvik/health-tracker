import { visit } from "@/server/account.ts";

/** Back from Google. The code is worth something only with the cookie this browser was given when it left, so nobody can sign someone else in with a link. */
export async function GET(req: Request) {
  const v = visit(req), code = new URL(req.url).searchParams.get("code");
  if (!v || !code) return new Response(null, { status: 303, headers: { location: "/account?again", "cache-control": "no-store" } });
  const { error } = await v.client.auth.exchangeCodeForSession(code).catch(() => ({ error: true }));
  return v.go(error ? "/account?again" : "/account");
}
