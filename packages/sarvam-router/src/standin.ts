import { STAND_IN, type Fetch } from "./http.ts";

/**
 * Stands in for Sarvam: in sample mode, and in tests. It answers in Sarvam's own shapes, so the same code reads both,
 * and it can be told to fail in every way we know. Every answer carries a mark, so it can never pass for Sarvam.
 */
export type Part = "hear" | "converse" | "think" | "safety" | "speak" | "other";
export interface Act {
  /** Waits this long before it answers. Infinity never answers. */
  slowMs?: number;
  /** Waits this long between the pieces of a stream. */
  gapMs?: number;
  /** Breaks the line after this many pieces. */
  cutAfter?: number;
  /** Can't be reached at all. */
  down?: boolean;
  /** Refuses, with this status and code. */
  status?: number; code?: string; retryAfter?: number;
  /** Sends bytes that are not an answer. */
  garbled?: boolean;
  /** Answers in the right shape, but with nothing in it that can be used. */
  wrong?: boolean;
  /** What it heard, or what it says. */
  text?: string;
  /** What `hear` takes the language to be, as Sarvam writes it. */
  language?: string | null;
  /** Tools it asks for, before it speaks. */
  calls?: { name: string; args: object }[];
  /** Safety questions it answers yes to. */
  yes?: string[];
}
const MOODS = {
  fine: {}, slow: { slowMs: 3_000 }, silent: { slowMs: Infinity }, cut_off: { cutAfter: 2 }, down: { down: true }, garbled: { garbled: true }, wrong: { wrong: true },
  nonsense: { text: "Blue seven under the quickly, spoon." }, unknown_tool: { calls: [{ name: "fly_to_the_moon", args: { height: 3 } }] },
  overloaded: { status: 503, code: "model_overloaded" }, busy: { status: 429, code: "rate_limit_exceeded_error" }, out_of_credits: { status: 402, code: "insufficient_quota_error" },
} satisfies Record<string, Act>;
export type Mood = keyof typeof MOODS;
/** What to do for each part. A list is used one by one, and its last entry repeats. */
export type Script = Partial<Record<Part, Mood | Act | (Mood | Act)[]>>;
export interface StandIn extends Fetch { sent: { part: Part; path: string; body: Record<string, unknown> }[] }

const lines: [RegExp, string][] = [
  [/bench|chest|push.?up|छाती/i, "Chest is done for today, so give it two days. Next time keep the same weight and add one rep to each set."],
  [/squat|leg|deadlift|पैर/i, "Your legs did the heavy work today. Walk a little tomorrow and leave squats for the day after."],
  [/\b(run|ran|running|jog)|\bkm\b|kilomet|cricket|badminton|football|दौड़/i, "Good running. Keep tomorrow easy so your calves recover."],
  [/dal|roti|egg|paneer|rice|chicken|खाना|दाल|रोटी/i, "That is a steady meal. Add curd or one more egg if you trained today."],
  [/stress|tired|anxious|sad|sleep|नींद|थक/i, "That sounds like a heavy day. Try five slow breaths. Keep tomorrow's session light."],
];
const reply = (text: string) => lines.find(([r]) => r.test(text))?.[1] ?? "Tell me what you trained, what you ate or how you slept, and I will work from that.";

/** The smallest value that fits a JSON schema. */
interface Schema { type?: string | string[]; enum?: unknown[]; properties?: Record<string, Schema> }
function blank(s: Schema): unknown {
  if (s.enum) return s.enum[0];
  const t = Array.isArray(s.type) ? s.type[0] : s.type;
  if (t === "object") return Object.fromEntries(Object.entries(s.properties ?? {}).map(([k, v]) => [k, blank(v)]));
  return { array: [], string: "", number: 0, integer: 0, boolean: false }[t ?? "string"] ?? null;
}

interface Asked {
  model?: string; stream?: boolean; text?: string; pace?: number; input?: string | string[]; speech_sample_rate?: number;
  messages?: { role: string; content: unknown }[]; tools?: { function: { name: string; parameters?: Schema } }[];
  response_format?: { json_schema: { schema: Schema } }; questions?: Record<string, { type: string; criteria?: object }>;
}
const SILENCE = "UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
const marks = { "x-request-id": "sample", [STAND_IN]: "1" };
const ok = (body: unknown, status = 200) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: marks });

const wait = (ms: number, signal: AbortSignal) => new Promise<void>((done, no) => {
  if (signal.aborted) return no(signal.reason);
  const t = ms === Infinity ? undefined : setTimeout(done, ms);
  signal.addEventListener("abort", () => { clearTimeout(t); no(signal.reason); }, { once: true });
});

/** Sends the pieces one by one. `size` cuts them again, to end inside a line or a letter as a real network does. */
function stream(pieces: Uint8Array[], act: Act, signal: AbortSignal, type: string, size: number): Response {
  async function* bytes() {
    for (const [i, p] of pieces.entries()) {
      if (i === act.cutAfter) throw new TypeError("terminated");
      if (i && act.gapMs) await wait(act.gapMs, signal);
      for (let at = 0; at < p.length; at += size) yield p.slice(at, at + size);
    }
  }
  const it = bytes();
  const body = new ReadableStream<Uint8Array>({
    async pull(c) { try { const n = await it.next(); if (n.done) c.close(); else c.enqueue(n.value); } catch (e) { c.error(e); } },
    async cancel() { await it.return(undefined); },
  });
  return new Response(body, { headers: { ...marks, "content-type": type } });
}

function talk(b: Asked, act: Act, signal: AbortSignal): Response {
  const tool = b.tools?.[0]?.function;
  const calls = act.calls ?? (act.wrong && tool ? [{ name: tool.name, args: Object.fromEntries(Object.keys(tool.parameters?.properties ?? { x: 0 }).map((k) => [k, "not on the card"])) }] : []);
  const text = act.wrong ? "" : act.text ?? lastSaid(b);
  const chunk = (delta: object, finish_reason: string | null = null) => ({ id: "sample", choices: [{ index: 0, delta, finish_reason }] });
  const events: unknown[] = [chunk({ role: "assistant", content: "" })];
  for (const [index, c] of calls.entries()) {
    const args = JSON.stringify(c.args), half = Math.ceil(args.length / 2);
    events.push(chunk({ tool_calls: [{ index, id: `call-${index}`, type: "function", function: { name: c.name, arguments: "" } }] }));
    for (const part of [args.slice(0, half), args.slice(half)]) events.push(chunk({ tool_calls: [{ index, function: { arguments: part } }] }));
  }
  for (const word of text.match(/\S+\s*/g) ?? []) events.push(chunk({ content: word }));
  events.push(chunk({}, calls.length ? "tool_calls" : "stop"), { id: "sample", choices: [], usage: { prompt_tokens: 100, completion_tokens: 20 } });
  const data = [...events.map((e) => JSON.stringify(e)), "[DONE]"].map((e) => new TextEncoder().encode(`data: ${e}\n\n`));
  return stream(act.garbled ? [new TextEncoder().encode("data: {<html>\n\n")] : data, act, signal, "text/event-stream", 11);
}
const lastSaid = (b: Asked) => { const said = b.messages?.findLast((m) => m.role === "user")?.content; return reply(typeof said === "string" ? said : ""); };

function think(b: Asked, act: Act) {
  const schema = b.response_format?.json_schema.schema;
  const oneObject = schema?.properties?.calls && schema.properties.say;
  const content = act.wrong ? "" : oneObject ? JSON.stringify({ calls: act.calls ?? [], say: act.text ?? lastSaid(b) }) : schema ? act.text ?? JSON.stringify(blank(schema)) : act.text ?? lastSaid(b);
  return ok({ id: "sample", choices: [{ finish_reason: "stop", message: { content } }], usage: { prompt_tokens: 100, completion_tokens: 20 } });
}
function judge(b: Asked, act: Act) {
  const answers = Object.fromEntries(Object.entries(act.wrong ? {} : b.questions ?? {}).map(([k, q]) => [k, q.type === "noul" ? { type: "noul", noul: act.yes?.includes(k) ? 0.97 : 0.02 } : q.type === "choice" ? { type: "choice", choice: Object.keys(q.criteria ?? {})[0], confidence: 0.5 } : { type: "score", score: 0, confidence: 0.5 }]));
  return ok({ model: b.model, answers, usage: { input_tokens: 100, output_tokens: 0 } });
}
/** Silence of about the length the words would take. */
function sound(b: Asked, act: Act, signal: AbortSignal) {
  const samples = Math.round(((b.text?.length ?? 0) / 14 / (b.pace ?? 1)) * (b.speech_sample_rate ?? 24_000));
  const bytes = new Uint8Array(act.wrong ? 0 : samples * 2), pieces: Uint8Array[] = [];
  for (let at = 0; at < bytes.length; at += 9_600) pieces.push(bytes.slice(at, at + 9_600));
  return stream(pieces, act, signal, "audio/pcm", 4_801);
}

function others(path: string, b: Asked): Response {
  if (path === "/v2/dictate") return ok({ request_id: "sample", transcript: "um bench forty, no fifty kilos", text: "Bench press, 50 kilos.", usage: { audio_duration_s: 0 }, output: { text: null } });
  if (path === "/v2/embeddings") return ok({ data: [b.input].flat().map((_, index) => ({ index, embedding: Array.from({ length: 768 }, (_, i) => (i === index ? 1 : 0)) })), usage: { prompt_tokens: 0 } });
  if (path === "/voices/clone") return ok({ request_id: "sample", audio_b64: SILENCE });
  if (path === "/voices/create") return ok({ status: "ok", data: { voice_id: "sample", status: "ready" } }, 201);
  if (path === "/translate") return ok({ request_id: "sample", translated_text: String(b.input), source_language_code: "en-IN" });
  if (path === "/transliterate") return ok({ request_id: "sample", transliterated_text: String(b.input), source_language_code: "en-IN" });
  if (path === "/text-lid") return ok({ request_id: "sample", language_code: "hi-IN", script_code: "Deva" });
  if (path === "/doc-ai/v1/job/parse") return ok({ job_id: "sample", status: "queued", run_id: "sample" }, 201);
  if (/^\/doc-ai\/v1\/job\/[^/]+\/status$/.test(path)) return ok({ job_id: "sample", status: "completed", usage: { pages_processed: 1, pages_total: 1 } });
  if (/^\/doc-ai\/v1\/job\/[^/]+\/results$/.test(path)) return ok({ job_id: "sample", status: "completed", documents: [] });
  if (path === "/dubbing/jobs") return ok({ status: "ok", message: "", data: { job_id: "sample", upload_url: null } });
  if (/^\/dubbing\/jobs\/[^/]+\/start$/.test(path)) return ok({ status: "ok", data: { job_id: "sample", status: "queued" } });
  if (/^\/dubbing\/jobs\/[^/]+\/live-status$/.test(path)) return ok({ status: "ok", data: { job_id: "sample", status: "completed", progress: 100 } });
  if (path.endsWith("/outbounds")) return ok({ attempt_id: "sample" });
  if (path === "/v1/conversations") return ok({ id: "sample" });
  if (path === "/v1/responses") return ok('data: {"type":"text-delta","delta":"Sample review: "}\n\ndata: {"type":"text-delta","delta":"three workouts this week."}\n\n');
  return ok({ error: { code: "not_found_error" } }, 404);
}

export function standIn(script: Script = {}): StandIn {
  const sent: StandIn["sent"] = [], turn = new Map<Part, number>();
  const answer: Fetch = async (url, init) => {
    const path = new URL(url).pathname;
    const b = (typeof init.body === "string" ? JSON.parse(init.body) : Object.fromEntries(init.body ?? [])) as Asked;
    const part: Part = path === "/speech-to-text" ? "hear" : path === "/v2/chat/completions" ? (b.stream ? "converse" : "think") : path === "/v2/systemone" ? "safety" : path.startsWith("/text-to-speech") ? "speak" : "other";
    sent.push({ part, path, body: b as Record<string, unknown> });
    const list = [script[part] ?? "fine"].flat(), n = turn.get(part) ?? 0;
    turn.set(part, n + 1);
    const next = list[Math.min(n, list.length - 1)] ?? "fine", act: Act = typeof next === "string" ? MOODS[next] : next;

    if (act.slowMs) await wait(act.slowMs, init.signal);
    if (act.down) throw new TypeError("fetch failed");
    if (act.status) return new Response(JSON.stringify({ error: { code: act.code, message: "The stand-in refused." } }), { status: act.status, headers: { ...marks, ...(act.retryAfter === undefined ? {} : { "retry-after": String(act.retryAfter) }) } });
    if (part === "converse") return talk(b, act, init.signal);
    if (path === "/text-to-speech/stream") return sound(b, act, init.signal);
    if (act.garbled) return ok("<html>not an answer</html>");
    if (act.cutAfter !== undefined) return stream([new TextEncoder().encode('{"id":')], { cutAfter: 0 }, init.signal, "application/json", 64);
    if (part === "hear") return ok({ request_id: "sample", transcript: act.wrong ? "" : act.text ?? "Aaj bench press kiya, chalis kilo, teen set das das ke.", language_code: act.wrong ? null : act.language === undefined ? "hi-IN" : act.language });
    if (part === "think") return think(b, act);
    if (part === "safety") return judge(b, act);
    if (part === "speak") return ok({ request_id: "sample", audios: act.wrong ? [] : [SILENCE] });
    return others(path, b);
  };
  return Object.assign(answer, { sent });
}
