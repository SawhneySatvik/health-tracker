import type { Fetch } from "./http.ts";

/**
 * Stands in for Sarvam when there is no key, when the credits are gone, and in tests. It answers in Sarvam's own shapes,
 * so the same code reads both. The router marks everything that came from here as a sample.
 */
const lines: [RegExp, string][] = [
  [/bench|chest|push.?up|छाती/i, "Chest is done for today, so give it two days. Next time keep the same weight and add one rep to each set. Eat some protein tonight, dal or eggs will do."],
  [/squat|leg|deadlift|पैर/i, "Your legs did the heavy work today. Walk a little tomorrow and leave squats for the day after. Sleep is what rebuilds them."],
  [/\b(run|ran|running|jog)|\bkm\b|kilomet|cricket|badminton|football|दौड़/i, "Good running. Keep tomorrow easy so your calves recover. Drink water before you feel thirsty."],
  [/dal|roti|egg|paneer|rice|chicken|खाना|दाल|रोटी/i, "That is a steady meal. Add curd or one more egg if you trained today, because your muscles are still rebuilding."],
  [/stress|tired|anxious|sad|sleep|नींद|थक/i, "That sounds like a heavy day. Try five slow breaths before you pick up the phone again. Keep tomorrow's session light."],
];
const reply = (text: string) => lines.find(([r]) => r.test(text))?.[1] ?? "Tell me what you trained, what you ate or how you slept, and I will work from that.";

/** The smallest value that fits a JSON schema. */
function blank(s: { type?: string | string[]; enum?: unknown[]; properties?: Record<string, object> }): unknown {
  if (s.enum) return s.enum[0];
  const t = Array.isArray(s.type) ? s.type[0] : s.type;
  if (t === "object") return Object.fromEntries(Object.entries(s.properties ?? {}).map(([k, v]) => [k, blank(v)]));
  return { array: [], string: "", number: 0, integer: 0, boolean: false }[t ?? "string"] ?? null;
}

type Body = { model?: string; messages?: { role: string; content: unknown }[]; response_format?: { json_schema: { schema: object } }; questions?: Record<string, { type: string; criteria?: object }>; input?: string | string[] };
const ok = (body: unknown, status = 200) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "x-request-id": "sample" } });

export const fakeSarvam: Fetch = async (url, init) => {
  const path = new URL(url).pathname;
  const b: Body = typeof init.body === "string" ? JSON.parse(init.body) : {};
  if (path === "/speech-to-text") return ok({ request_id: "sample", transcript: "Aaj bench press kiya, chalis kilo, teen set das das ke.", language_code: "hi-IN" });
  if (path === "/v2/dictate") return ok({ request_id: "sample", transcript: "um bench forty, no fifty kilos", text: "Bench press, 50 kilos.", usage: { audio_duration_s: 0 }, output: { text: null } });
  if (path === "/v2/chat/completions") {
    const asked = b.messages?.at(-1)?.content;
    const content = b.response_format ? JSON.stringify(blank(b.response_format.json_schema.schema)) : reply(typeof asked === "string" ? asked : "");
    return ok({ id: "sample", choices: [{ finish_reason: "stop", message: { content } }], usage: { prompt_tokens: 0, completion_tokens: 0 } });
  }
  if (path === "/v2/systemone") {
    const answers = Object.fromEntries(Object.entries(b.questions ?? {}).map(([k, q]) => [k, q.type === "noul" ? { type: "noul", noul: 0.02 } : q.type === "choice" ? { type: "choice", choice: Object.keys(q.criteria ?? {})[0], confidence: 0.5 } : { type: "score", score: 0, confidence: 0.5 }]));
    return ok({ model: b.model, answers, usage: { input_tokens: 0, output_tokens: 0 } });
  }
  if (path === "/v2/embeddings") return ok({ data: [b.input].flat().map((_, index) => ({ index, embedding: Array.from({ length: 768 }, (_, i) => (i === index ? 1 : 0)) })), usage: { prompt_tokens: 0 } });
  // A tenth of a second of silence.
  if (path === "/text-to-speech") return ok({ request_id: "sample", audios: ["UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA="] });
  if (path === "/voices/clone") return ok({ request_id: "sample", audio_b64: "UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=" });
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
};
