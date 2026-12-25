import { fromStatus, RouterError } from "./errors.ts";

export interface Call {
  method: "GET" | "POST" | "PUT";
  url: string;
  json?: unknown;
  form?: FormData;
  headers?: Record<string, string>;
  signal: AbortSignal;
}
/** Anything shaped like fetch. The fake provider and the tests put their own here. */
export type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body?: string | FormData; signal: AbortSignal }) => Promise<Response>;

export const API = "https://api.sarvam.ai";

/** "3" means seconds. It can also be a date. */
export function retryAfter(value: string | null, now = Date.now()): number | undefined {
  if (!value) return undefined;
  const s = Number(value);
  if (Number.isFinite(s)) return Math.max(0, s * 1000);
  const at = Date.parse(value);
  return Number.isNaN(at) ? undefined : Math.max(0, at - now);
}

export interface Answer { res: Response; requestId?: string }

/** Sends one request once. Every way it can fail comes out as a RouterError. */
export async function send(fetcher: Fetch, call: Call): Promise<Answer> {
  let res: Response;
  try {
    res = await fetcher(call.url, {
      method: call.method,
      headers: { ...(call.json === undefined ? {} : { "Content-Type": "application/json" }), ...call.headers },
      body: call.form ?? (call.json === undefined ? undefined : JSON.stringify(call.json)),
      signal: call.signal,
    });
  } catch (e) {
    if (call.signal.aborted) throw new RouterError("timeout", "Sarvam took too long.");
    throw new RouterError("network", `Sarvam could not be reached (${(e as Error).name}).`);
  }
  const requestId = res.headers.get("x-request-id") ?? undefined;
  if (res.ok) return { res, requestId };
  const body = (await res.json().catch(() => ({}))) as { error?: { code?: string; request_id?: string } };
  // The message can quote the request, so only the code is kept.
  throw fromStatus(res.status, body.error?.code, retryAfter(res.headers.get("retry-after")), body.error?.request_id ?? requestId);
}

export async function readJson<T>(a: Answer): Promise<T> {
  try { return (await a.res.json()) as T; }
  catch (e) {
    if ((e as Error).name === "TimeoutError" || (e as Error).name === "AbortError") throw new RouterError("timeout", "Sarvam took too long.");
    throw new RouterError("bad_answer", "Sarvam's answer could not be read.", { requestId: a.requestId });
  }
}
