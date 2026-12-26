import { googleOn, siteOf, visit } from "@/server/account.ts";
import { ours } from "@/server/http.ts";

/** Off to Google, by way of Supabase. What proves on the way back that it was this browser stays here in a cookie. */
export async function GET(req: Request) {
  const v = visit(req); if (!v || !ours(req) || !(await googleOn(v.record))) return new Response(null, { status: 303, headers: { location: "/account", "cache-control": "no-store" } });
  const { data } = await v.client.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${siteOf(req)}/api/account/back`, skipBrowserRedirect: true, queryParams: { prompt: "select_account" } } });
  return v.go(data.url ?? "/account?again");
}
