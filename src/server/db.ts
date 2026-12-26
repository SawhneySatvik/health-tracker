import "server-only";
import type { Ask } from "@taal/store/limits";

type Env = Record<string, string | undefined>;

/** Runs one of the database's functions as our server. Null until both settings are there. The key never leaves this file, and no error repeats what was sent. */
export function database(env: Env, send: typeof fetch = fetch): Ask | null {
  const { SUPABASE_URL: url, SUPABASE_SECRET_KEY: key } = env;
  if (!url || !key) return null;
  return async (name, args) => {
    const r = await send(`${url.replace(/\/$/, "")}/rest/v1/rpc/${name}`, {
      method: "POST", headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify(args), signal: AbortSignal.timeout(1_500), cache: "no-store",
    });
    if (!r.ok) throw new Error(`The database refused ${name} (${r.status}).`);
    const text = await r.text(); return text ? JSON.parse(text) : null;
  };
}
