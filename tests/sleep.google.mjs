// A stand-in for Google on this Mac: the page where someone says yes, the token, the sleep, and giving the permission back.
// The answers have the shapes of Google's own pages, and it is as strict as those pages say Google is. It is not Google, and proves nothing about Google.
//   node tests/sleep.google.mjs [port]        3397 when none is given
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";

export const ID = "stand-in-id", SECRET = "stand-in-secret", SCOPE = "https://www.googleapis.com/auth/googlehealth.sleep.readonly";
const MINUTE = 60_000, INDIA = 330;
const iso = (ms) => `${new Date(ms).toISOString().slice(0, 19)}Z`;

/** One night as `reconcile` gives it. `ago`: minutes since waking. `asleep`: minutes. */
export function night({ ago = 60, asleep = 430, awake = 42, main = true, nap = false, processed = true, summary = true, offset = INDIA, now = Date.now() } = {}) {
  const end = now - ago * MINUTE, start = end - (asleep + awake) * MINUTE, off = `${offset * 60}s`;
  return {
    dataPointName: `users/1000000001/dataTypes/sleep/dataPoints/${end}`,
    sleep: {
      interval: { startTime: iso(start), startUtcOffset: off, endTime: iso(end), endUtcOffset: off }, type: "STAGES",
      stages: [{ startTime: iso(start), startUtcOffset: off, endTime: iso(start + 32 * MINUTE), endUtcOffset: off, type: "LIGHT" }],
      // Google leaves out what is false.
      metadata: { stagesStatus: "SUCCEEDED", ...(processed ? { processed: true } : { processed: false }), ...(main && { mainSleep: true }), ...(nap && { nap: true }) },
      ...(summary && { summary: { minutesInSleepPeriod: String(asleep + awake), minutesAsleep: String(asleep), minutesAwake: String(awake), minutesToFallAsleep: "0", minutesAfterWakeUp: "0", stagesSummary: [{ type: "LIGHT", minutes: String(asleep), count: "14" }, { type: "AWAKE", minutes: String(awake), count: "9" }] } }),
    },
  };
}
const refusal = (code, status, reason, more = {}) => ({ code, body: { error: { code, message: "The stand-in says no.", status, details: [{ "@type": "type.googleapis.com/google.rpc.ErrorInfo", reason, domain: "health.googleapis.com", metadata: more }] } } });
/** What Google can answer, by name. The first ones are nights. */
export const SAYS = {
  usual: () => [night()],
  short: () => [night({ asleep: 240, awake: 12 })],
  two: () => [night({ ago: 60 + 24 * 60, asleep: 300 }), night({ asleep: 400 }), night({ ago: 5, asleep: 25, awake: 2, main: false, nap: true })],
  before: () => [night({ ago: 35 * 60 })],
  working: () => [night({ processed: false, main: false, summary: false }), night({ ago: 60 + 24 * 60 })],
  none: () => [], missing: () => null,
  not_linked: () => refusal(400, "FAILED_PRECONDITION", "ACCOUNT_NOT_LINKED", { redirect_uri: "https://stand-in.invalid/sign-up" }),
  no_scope: () => refusal(403, "PERMISSION_DENIED", "MISSING_OAUTH_SCOPE"), denied: () => refusal(403, "PERMISSION_DENIED", "DATA_ACCESS_DENIED"),
  quota: () => refusal(429, "RESOURCE_EXHAUSTED", "RATE_LIMIT_EXCEEDED"), away: () => refusal(503, "UNAVAILABLE", "UNAVAILABLE"), expired: () => refusal(401, "UNAUTHENTICATED", "ACCESS_TOKEN_EXPIRED"),
};

/** Starts it. `says` picks the answer, `hiccup` makes that many reads fail first, `slow` holds each read back for so many ms, `keeps` refuses to take the permission back, `ticked` is the box for sleep. */
export async function google(port = 0, { back = ["http://127.0.0.1:3310/api/sleep/back"] } = {}) {
  const codes = new Map(), tokens = new Map(), none = () => /** @type {string[]} */ ([]);
  const g = {
    says: "usual", hiccup: 0, slow: 0, keeps: false, ticked: true, calls: none(), problems: none(), tokens, back, url: "", stop: async () => {},
    /** Says yes without a page, for tests of the server alone. */
    yes(/** @type {string} */ address, ticked = true) { const q = new URL(address).searchParams, wrong = asked(q); if (wrong) throw new Error(wrong); return { code: yes(q, ticked), state: q.get("state") ?? "" }; },
    /** Permissions that were given and not given back. */
    open: () => [...tokens.values()].filter((t) => !t.gone).length,
    again() { Object.assign(g, { says: "usual", hiccup: 0, slow: 0, keeps: false, ticked: true, calls: none(), problems: none() }); tokens.clear(); },
  };
  const no = (why) => { g.problems.push(why); return { code: 400, body: { error: "invalid_request", error_description: why } }; };
  const ASKED = ["client_id", "redirect_uri", "response_type", "scope", "access_type", "prompt", "state", "code_challenge", "code_challenge_method"];
  /** Everything the page may ask for, and nothing more. */
  function asked(q) {
    const strange = [...q.keys()].filter((k) => !ASKED.includes(k)); if (strange.length) return `asked for more: ${strange}`;
    if (q.get("client_id") !== ID) return "another client"; if (!g.back.includes(q.get("redirect_uri"))) return `redirect_uri_mismatch: ${q.get("redirect_uri")}`;
    if (q.get("response_type") !== "code") return "not for a code"; if (q.get("scope") !== SCOPE) return "another scope"; if (q.get("access_type") !== "online") return "lasting access";
    if ((q.get("state") ?? "").length < 32) return "no state worth the name"; if (!/^[\w-]{43}$/.test(q.get("code_challenge") ?? "") || q.get("code_challenge_method") !== "S256") return "no proof with S256";
    return null;
  }
  const yes = (q, ticked) => { const code = `4/${randomBytes(24).toString("base64url")}`; codes.set(code, { back: q.get("redirect_uri"), challenge: q.get("code_challenge"), scope: ticked ? SCOPE : "", until: Date.now() + 10 * MINUTE }); return code; };
  function token(f) {
    const c = codes.get(f.get("code")); codes.delete(f.get("code"));
    if (f.get("client_id") !== ID || f.get("client_secret") !== SECRET) { g.problems.push("wrong secret"); return { code: 401, body: { error: "invalid_client", error_description: "Unauthorized" } }; }
    if (f.get("grant_type") !== "authorization_code") return no("another kind of grant");
    // Used before, unknown, too old, for another address, or without the proof: Google has one answer for all of them.
    if (!c || c.until < Date.now() || c.back !== f.get("redirect_uri") || createHash("sha256").update(f.get("code_verifier") ?? "").digest("base64url") !== c.challenge) return { code: 400, body: { error: "invalid_grant", error_description: "Bad Request" } };
    const t = `ya29.${randomBytes(32).toString("base64url")}`; tokens.set(t, { scope: c.scope, gone: false });
    return { code: 200, body: { access_token: t, expires_in: 3599, scope: c.scope, token_type: "Bearer" } };
  }
  function sleep(q, bearer) {
    const t = tokens.get(bearer); if (!t || t.gone) return refusal(401, "UNAUTHENTICATED", "ACCESS_TOKEN_INVALID"); if (!t.scope.includes(SCOPE)) return SAYS.no_scope();
    const m = /^sleep\.interval\.end_time >= "(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ)" AND sleep\.interval\.end_time < "(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ)"$/.exec(q.get("filter") ?? "");
    if (!m || Number(q.get("pageSize") ?? 1) < 0) { g.problems.push(`filter: ${q.get("filter")}`); return refusal(400, "INVALID_ARGUMENT", "INVALID_DATA_POINT_FILTER"); }
    if (g.hiccup > 0) { g.hiccup--; return SAYS.away(); }
    const said = SAYS[g.says](); if (said === null) return { code: 200, body: {} }; if (!Array.isArray(said)) return said;
    return { code: 200, body: { dataPoints: said.filter((p) => p.sleep.interval.endTime >= m[1] && p.sleep.interval.endTime < m[2]), nextPageToken: "" } };
  }
  const page = (q) => `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><title>Stand-in for Google</title><style>body{font:18px/1.5 system-ui;max-width:30em;margin:40px auto;padding:0 20px}button{font:inherit;padding:12px 20px;margin:6px 8px 6px 0}</style>
<h1>This is not Google</h1><p>It is a stand-in on this computer, for trying things out. Taal asks to see your sleep, once.</p>
<form method="post" action="/decide"><input type="hidden" name="q" value="${q.toString().replaceAll("&", "&amp;").replaceAll('"', "&quot;")}">
<label><input type="checkbox" name="ticked" ${g.ticked ? "checked" : ""}> See your sleep data in Google Health</label><p><label>What it will answer: <select name="says">${Object.keys(SAYS).map((s) => `<option${s === g.says ? " selected" : ""}>${s}</option>`).join("")}</select></label></p>
<button name="go" value="yes">Continue</button><button name="go" value="no">Cancel</button></form></html>`;

  const server = createServer(async (req, res) => {
    let text = ""; for await (const c of req) text += c;
    const u = new URL(req.url, "http://127.0.0.1"), q = u.searchParams, f = new URLSearchParams(text), send = ({ code, body }) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
    if (u.pathname === "/favicon.ico") { res.writeHead(204); return res.end(); }
    g.calls.push(`${req.method} ${u.pathname}`);
    const on = (to, more) => { const t = new URL(to); for (const [k, v] of Object.entries(more)) t.searchParams.set(k, v); res.writeHead(302, { location: t.href }); res.end(); };
    if (req.method === "GET" && u.pathname === "/o/oauth2/v2/auth") {
      const wrong = asked(q); if (wrong) { g.problems.push(wrong); res.writeHead(400, { "content-type": "text/plain" }); return res.end(`The stand-in refuses: ${wrong}`); }
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); return res.end(page(q));
    }
    if (req.method === "POST" && u.pathname === "/decide") {
      const w = new URLSearchParams(f.get("q")); if (asked(w)) return send(no("a changed request")); g.says = f.get("says") in SAYS ? f.get("says") : g.says;
      return f.get("go") === "yes" ? on(w.get("redirect_uri"), { state: w.get("state"), code: yes(w, f.has("ticked")), scope: f.has("ticked") ? SCOPE : "" }) : on(w.get("redirect_uri"), { error: "access_denied", state: w.get("state") });
    }
    if (req.method === "POST" && u.pathname === "/token") return send(token(f));
    if (req.method === "GET" && u.pathname === "/v4/users/me/dataTypes/sleep/dataPoints:reconcile") { if (g.slow) await new Promise((ok) => setTimeout(ok, g.slow)); return send(sleep(q, (req.headers.authorization ?? "").replace(/^Bearer /, ""))); }
    if (req.method === "POST" && u.pathname === "/revoke") {
      const t = tokens.get(f.get("token")); if (g.keeps || !t || t.gone) return send({ code: 400, body: { error: "invalid_token" } });
      t.gone = true; return send({ code: 200, body: {} });
    }
    g.problems.push(`no such door: ${req.method} ${u.pathname}`); send({ code: 404, body: { error: "not_found" } });
  });
  await new Promise((ok, bad) => { server.once("error", bad); server.listen(port, "127.0.0.1", ok); });
  g.url = `http://127.0.0.1:${server.address().port}`; g.stop = async () => { server.closeAllConnections(); await new Promise((ok) => server.close(ok)); };
  return g;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const port = Number(process.argv[2] ?? 3397), g = await google(port, { back: ["http://127.0.0.1:3310/api/sleep/back", "http://localhost:3310/api/sleep/back", "http://127.0.0.1:3000/api/sleep/back", "http://localhost:3000/api/sleep/back"] }).catch((e) => { console.error(e.code === "EADDRINUSE" ? `Something else is on port ${port}.` : e); process.exit(1); });
  console.log(`A stand-in for Google, for sleep only: ${g.url}`);
}
