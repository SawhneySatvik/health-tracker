import { fromStatus, RouterError } from "./errors.ts";
import { until } from "./watch.ts";

export interface Call {
  method: "GET" | "POST" | "PUT" | "DELETE";
  url: string;
  json?: unknown;
  form?: FormData;
  headers?: Record<string, string>;
  /** Fires with a RouterError that says why the call was stopped. */
  signal: AbortSignal;
}
/** Anything shaped like fetch. The stand-in and the tests put their own here. */
export type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body?: string | FormData; signal: AbortSignal }) => Promise<Response>;

export const API = "https://api.sarvam.ai";
/** The stand-in puts this on every answer, so it can never pass for Sarvam. */
export const STAND_IN = "x-stand-in";

/** "3" means seconds. It can also be a date. */
export function retryAfter(value: string | null, now = Date.now()): number | undefined {
  if (!value) return undefined;
  const s = Number(value);
  if (Number.isFinite(s)) return Math.max(0, s * 1000);
  const at = Date.parse(value);
  return Number.isNaN(at) ? undefined : Math.max(0, at - now);
}

export interface Answer { res: Response; signal: AbortSignal; requestId?: string; standIn: boolean }

/** Sends one request once. Every way it can fail comes out as a RouterError. */
export async function send(fetcher: Fetch, call: Call): Promise<Answer> {
  let res: Response;
  try {
    res = await until(fetcher(call.url, {
      method: call.method,
      headers: { ...(call.json === undefined ? {} : { "Content-Type": "application/json" }), ...call.headers },
      body: call.form ?? (call.json === undefined ? undefined : JSON.stringify(call.json)),
      signal: call.signal,
    }), call.signal);
  } catch (e) {
    if (call.signal.aborted) throw call.signal.reason;
    throw new RouterError("network", `Sarvam could not be reached (${(e as Error).name}).`);
  }
  const requestId = res.headers.get("x-request-id") ?? undefined;
  if (res.ok) return { res, signal: call.signal, requestId, standIn: res.headers.has(STAND_IN) };
  const body = (await until(res.json().catch(() => ({})), call.signal)) as { error?: { code?: string; request_id?: string } } | null;
  // The message can quote the request, so only the code is kept.
  throw fromStatus(res.status, body?.error?.code, retryAfter(res.headers.get("retry-after")), body?.error?.request_id ?? requestId);
}

export async function readJson<T>(a: Answer): Promise<T> {
  try { return (await until(a.res.json(), a.signal)) as T; }
  catch (e) {
    if (a.signal.aborted) throw a.signal.reason;
    if (e instanceof SyntaxError) throw new RouterError("bad_answer", "Sarvam's answer could not be read.", { requestId: a.requestId });
    throw new RouterError("network", "The line to Sarvam broke.", { requestId: a.requestId });
  }
}

/** The body as it arrives. Leaving the loop early lets go of the connection. */
export async function* readBytes(a: Answer): AsyncGenerator<Uint8Array> {
  if (!a.res.body) return;
  const reader = a.res.body.getReader();
  try {
    for (;;) {
      const { done, value } = await until(reader.read(), a.signal);
      if (done) return;
      if (value.length) yield value;
    }
  } catch (e) {
    if (a.signal.aborted) throw a.signal.reason;
    throw e instanceof RouterError ? e : new RouterError("cut_off", "The answer stopped part way.", { requestId: a.requestId });
  } finally { reader.cancel().catch(() => {}); }
}
