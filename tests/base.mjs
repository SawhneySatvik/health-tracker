// A stand-in for Supabase on this Mac: the real files of supabase/migrations in a Postgres that lives in memory, and as much of Supabase's own doors as our server uses.
// Nothing is kept when it stops. It listens on this computer only, and its keys are made up.
//   node tests/base.mjs [port]        3399 when none is given
// The settings for the app that go with it: SUPABASE_URL is this address, with SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY. The two keys have to differ: by them it tells our server from everybody else.
import { createServer } from "node:http";
import { generateKeyPairSync, randomUUID, sign, verify } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { PGlite } from "@electric-sql/pglite";

export const PUBLIC = "stand-in-public", SECRET = "stand-in-secret";
const folder = new URL("../supabase/migrations/", import.meta.url);
/** What a new project has before our own files run. The same as in packages/store/test/database.ts. */
const SUPABASE = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  create schema auth; grant usage on schema auth to anon, authenticated, service_role;
  create table auth.users (id uuid primary key, is_anonymous boolean not null default false);
  create function auth.jwt() returns jsonb language sql stable as $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
  create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;`;

/** Starts it. Gives its address, a look inside, and a way to stop. */
export async function base(port = 3399) {
  // The database reads its clock from here, so a test can move it on. Sign-ins go by the real one, which is also the app's.
  const real = Date.now.bind(Date); let ahead = 0; Date.now = () => real() + ahead;
  const db = new PGlite(); await db.exec(SUPABASE);
  for (const f of readdirSync(folder).filter((n) => n.endsWith(".sql")).sort()) await db.exec(readFileSync(new URL(f, folder), "utf8"));

  const pair = generateKeyPairSync("ec", { namedCurve: "P-256" }), jwk = { ...pair.publicKey.export({ format: "jwk" }), kid: "one", alg: "ES256", use: "sig" };
  const people = new Map(), refresh = new Map(), b64 = (x) => Buffer.from(JSON.stringify(x)).toString("base64url"), seconds = () => Math.floor(real() / 1000);
  const tokenOf = (p) => { const t = `${b64({ alg: "ES256", kid: "one", typ: "JWT" })}.${b64({ sub: p.id, role: "authenticated", email: p.email, is_anonymous: false, exp: seconds() + 3600, iat: seconds(), aud: "authenticated" })}`; return `${t}.${sign("sha256", Buffer.from(t), { key: pair.privateKey, dsaEncoding: "ieee-p1363" }).toString("base64url")}`; };
  const session = (p) => { const r = randomUUID(); refresh.set(r, p); return { access_token: tokenOf(p), refresh_token: r, expires_in: 3600, expires_at: seconds() + 3600, token_type: "bearer", user: { id: p.id, email: p.email, aud: "authenticated", role: "authenticated" } }; };
  const claimsOf = (token) => { try { const [h, c, s] = token.split("."); if (!verify("sha256", Buffer.from(`${h}.${c}`), { key: pair.publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(s, "base64url"))) return null; const claims = JSON.parse(Buffer.from(c, "base64url")); return claims.exp > seconds() ? claims : null; } catch { return null; } };
  const isThere = async (p) => p && (await db.query("select 1 from auth.users where id = $1", [p.id])).rows.length > 0;

  /** Runs one thing as the role that asks, the way Supabase's own door does. */
  async function as(who, run) {
    let out;
    await db.transaction(async (tx) => {
      if (who.claims) await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(who.claims)]);
      await tx.exec(`set local role ${who.role}`); out = await run(tx);
    });
    return out;
  }
  const shapes = new Map();
  /** One of our functions, with its arguments by name, each turned into the type the function asks for. */
  async function call(who, name, args) {
    if (!shapes.has(name)) {
      const { rows } = await db.query("select p.oid::int, coalesce(p.proargnames, '{}') names, array(select format_type(t, null) from unnest(p.proargtypes) with ordinality u(t, n) order by n) types, p.prorettype = 'void'::regtype as nothing from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = $1", [name]);
      if (!rows.length) return { status: 404, body: { code: "PGRST202", message: "There is no such function." } };
      shapes.set(name, rows[0]);
    }
    const { names, types, nothing } = shapes.get(name), given = Object.keys(args), unknown = given.find((k) => !names.includes(k));
    if (unknown) return { status: 404, body: { code: "PGRST202", message: "The function takes no such argument." } };
    const q = (s) => `"${s.replaceAll('"', '""')}"`, list = given.map((k) => `${q(k)} ${types[names.indexOf(k)]}`).join(", ");
    const sql = given.length ? `select public.${q(name)}(${given.map((k) => `${q(k)} => a.${q(k)}`).join(", ")}) as x from jsonb_to_record($1::jsonb) as a(${list})` : `select public.${q(name)}() as x`;
    const x = await as(who, async (tx) => (await tx.query(sql, given.length ? [JSON.stringify(args)] : [])).rows[0]?.x);
    return nothing ? { status: 204 } : { status: 200, body: x ?? null };
  }
  /** The three things /api/account does with the yes, straight on the real table and under its own rules. */
  async function consents(who, method, body) {
    if (method === "GET") return { status: 200, body: await as(who, async (tx) => (await tx.query("select id from public.consents where what = 'health' and withdrawn_at is null limit 1")).rows) };
    if (method === "PATCH") { await as(who, (tx) => tx.query("update public.consents set withdrawn_at = $1 where what = 'health' and withdrawn_at is null", [body.withdrawn_at])); return { status: 204 }; }
    await as(who, (tx) => tx.query("insert into public.consents (what, words_version) values ($1, $2)", [body.what, body.words_version])); return { status: 201 };
  }

  async function answer(req, path, query, body) {
    const key = req.headers.apikey, bearer = (req.headers.authorization ?? "").replace(/^Bearer /, "");
    const sign_in = { external: { google: false, email: true }, mailer_autoconfirm: true, disable_signup: false };
    if (path === "/auth/v1/settings") return { status: 200, body: sign_in };
    if (path === "/auth/v1/.well-known/jwks.json") return { status: 200, body: { keys: [jwk] } };
    if (key !== PUBLIC && key !== SECRET) return { status: 401, body: { code: "PGRST301", message: "That key isn't one of the two." } };
    if (path === "/auth/v1/signup") {
      const email = String(body.email).toLowerCase(); if (await isThere(people.get(email))) return { status: 422, body: { error_code: "user_already_exists", code: 422, msg: "" } };
      const p = { id: randomUUID(), email, password: body.password }; people.set(email, p); await db.query("insert into auth.users (id) values ($1)", [p.id]); return { status: 200, body: session(p) };
    }
    if (path === "/auth/v1/token") {
      const again = query.get("grant_type") === "refresh_token", p = again ? refresh.get(body.refresh_token) : people.get(String(body.email).toLowerCase());
      if (again) refresh.delete(body.refresh_token);
      return (await isThere(p)) && (again || p.password === body.password) ? { status: 200, body: session(p) } : { status: 400, body: { error_code: again ? "refresh_token_not_found" : "invalid_credentials", code: 400, msg: "" } };
    }
    if (path === "/auth/v1/logout") return { status: 204 };
    if (path === "/test/clock" && key === SECRET) { ahead = Number(body.days ?? 0) * 86_400_000 + Number(body.minutes ?? 0) * 60_000; return { status: 200, body: { now: new Date(real() + ahead).toISOString() } }; }
    if (path === "/test/sql" && key === SECRET) return { status: 200, body: (await db.query(String(body.sql))).rows };
    if (!path.startsWith("/rest/v1/")) return { status: 404, body: { message: "The stand-in has no such door." } };
    const claims = bearer === SECRET || bearer === PUBLIC ? null : claimsOf(bearer); if (bearer && bearer !== SECRET && bearer !== PUBLIC && !claims) return { status: 401, body: { code: "PGRST303", message: "The sign-in ran out." } };
    const who = claims ? { role: "authenticated", claims } : { role: key === SECRET && bearer === SECRET ? "service_role" : "anon" }, name = /^\/rest\/v1\/rpc\/(\w+)$/.exec(path)?.[1];
    if (name) return call(who, name, body ?? {});
    if (path === "/rest/v1/consents") return consents(who, req.method, body);
    return { status: 404, body: { code: "PGRST205", message: "The stand-in has no such table." } };
  }

  const server = createServer(async (req, res) => {
    let out;
    try {
      let text = ""; for await (const c of req) text += c;
      const u = new URL(req.url, "http://127.0.0.1"); out = await answer(req, u.pathname, u.searchParams, text ? JSON.parse(text) : {});
    } catch (e) {
      // The same codes and numbers the real one gives. Its message is left out here too, because it can quote what was sent.
      const code = e?.code ?? "XX000"; out = { status: code === "42501" ? 403 : /^23/.test(code) ? 409 : /^XX/.test(code) ? 500 : 400, body: { code, message: "" } };
      if (!e?.code || process.env.TELL) console.error(req.url, code, e?.message);
    }
    if (out.status === 404) console.log("not here:", req.method, req.url.split("?")[0]);
    res.writeHead(out.status, { "content-type": "application/json" }); res.end("body" in out ? JSON.stringify(out.body) : undefined);
  });
  await new Promise((ok, no) => { server.once("error", no); server.listen(port, "127.0.0.1", ok); });
  return { url: `http://127.0.0.1:${server.address().port}`, db, stop: async () => { server.closeAllConnections(); await new Promise((ok) => server.close(ok)); Date.now = real; await db.close(); } };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const port = Number(process.argv[2] ?? 3399), b = await base(port).catch((e) => { console.error(e.code === "EADDRINUSE" ? `Something else is on port ${port}.` : e); process.exit(1); });
  console.log(`ready: ${b.url}`);
}
