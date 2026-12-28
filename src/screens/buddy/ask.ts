import { inExample } from "@/device/example";
import type { Why } from "@/buddy/shapes";

/** One question to one of our own routes. The reason for a no comes back as a word. The answer is read without the checker our server uses, to keep a friend's page small. */
export async function askServer<T>(path: string, body?: object): Promise<{ ok: T } | { why: Why }> {
  // In the example a made-up buddy answers, and nothing leaves. A real link that somebody opens is still real.
  if (inExample() && !/\/with(\/|\?|$)/.test(path)) return (await import("../example/pair")).answer(path, body) as Promise<{ ok: T } | { why: Why }>;
  const r = await fetch(path, { ...(body && { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }), cache: "no-store", signal: AbortSignal.timeout(15_000) }).catch(() => null);
  const said = (await r?.json().catch(() => null)) as (T & { why?: Why }) | null;
  return r?.ok && said ? { ok: said } : { why: said?.why ?? (r?.status === 404 || r?.status === 501 ? "closed" : "away") };
}
