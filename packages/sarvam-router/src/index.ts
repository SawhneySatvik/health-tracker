import { RouterError } from "./errors.ts";
import { readJson } from "./http.ts";
import { toLanguage, toSarvam, type Language } from "./languages.ts";
import { charCost, guessTokens, minuteCost, PAGE_COST, tokenCost } from "./pricing.ts";
import { Core, type Http, type Options } from "./router.ts";
import type { Audio, Caller, Result, Speech, Step, Task } from "./types.ts";

export { RouterError, type Reason } from "./errors.ts";
export { LANGUAGES, toLanguage, toSarvam, type Language } from "./languages.ts";
export { CAPS, FileLedger, Ledger, type Caps } from "./ledger.ts";
export { ROUTES } from "./routes.ts";
export type { LogLine, Options } from "./router.ts";
export type { Audio, Caller, Product, Result, Speech, Task, Trace } from "./types.ts";

export interface Message { role: "user" | "assistant"; content: string }
export interface Prompt { system: string; messages: Message[]; maxTokens?: number }
/** A yes or no question, one choice from several, or a place on a scale. */
export type Question =
  | { type: "noul"; instructions: string; criteria?: { true: string; false: string } }
  | { type: "choice"; instructions?: string; criteria: Record<string, string> }
  | { type: "score"; instructions?: string; criteria: string[] };
export interface Decision { noul?: number; choice?: string; score?: number; confidence?: number; probabilities?: Record<string, number> | number[] }
/** Whose voice it is, and when they agreed. Without it no voice is made or used. */
export interface Consent { speaker: string; agreedAt: string }
export interface AgentPlace { orgId: string; workspaceId: string; apiKey: string; appId: string; appVersion: number; connectionId: string; agentPhone: string }

const blob = (a: { bytes: Uint8Array; mime: string }) => new Blob([a.bytes as Uint8Array<ArrayBuffer>], { type: a.mime.split(";")[0] });
const ending = (mime: string) => ({ "audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "m4a", "audio/mpeg": "mp3", "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg" })[mime.split(";")[0]!] ?? "wav";
const need = (ok: unknown, message: string) => { if (!ok) throw new RouterError("bad_request", message); };
const agreed = (c: Consent | undefined) => { if (!c?.speaker?.trim() || Number.isNaN(Date.parse(c.agreedAt))) throw new RouterError("consent_needed", "The speaker has to agree first."); };

interface ChatAnswer { id: string; choices: { finish_reason: string; message: { content: string | null } }[]; usage?: { prompt_tokens: number; completion_tokens: number } }

/** The one door to Sarvam. Ask for a task. Models, limits, retries, fallbacks and money are its business. */
export function createRouter(options: Options = {}) {
  const core = new Core(options);

  const chat = <T>(task: Task, caller: Caller, p: Prompt & { image?: { base64: string; mime: string }; schema?: { name: string; schema: object }; think?: "low" }, parse: (text: string) => T) => {
    const max = p.maxTokens ?? 500;
    const text = p.system + p.messages.map((m) => m.content).join("");
    return core.run<T>(task, caller, {
      input: p,
      // An image is counted as 1,500 tokens.
      estimate: (s) => tokenCost(s.model, guessTokens(text) + (p.image ? 1500 : 0), max),
      run: async (s, http) => {
        const messages: object[] = [{ role: "system", content: p.system }, ...p.messages];
        if (p.image) {
          const last = p.messages.at(-1)!;
          messages[messages.length - 1] = { role: last.role, content: [{ type: "text", text: last.content }, { type: "image_url", image_url: { url: `data:${p.image.mime};base64,${p.image.base64}` } }] };
        }
        const a = await http({ method: "POST", path: "/v2/chat/completions", json: {
          model: s.model, messages, max_tokens: max, temperature: p.schema ? 0 : 0.5,
          ...(p.think ? { reasoning_effort: p.think } : {}),
          ...(p.schema ? { response_format: { type: "json_schema", json_schema: { name: p.schema.name, schema: p.schema.schema, strict: true } } } : {}),
        } });
        const r = await readJson<ChatAnswer>(a);
        const content = r.choices?.[0]?.message?.content?.trim();
        if (!content || r.choices[0]!.finish_reason === "length") throw new RouterError("bad_answer", "The answer came back empty or cut off.", { requestId: a.requestId });
        return { value: parse(content), credits: r.usage ? tokenCost(s.model, r.usage.prompt_tokens, r.usage.completion_tokens) : tokenCost(s.model, guessTokens(text), max), requestId: a.requestId ?? r.id };
      },
    });
  };
  const json = <T>(text: string): T => { try { return JSON.parse(text) as T; } catch { throw new RouterError("bad_answer", "The answer was not valid JSON."); } };

  const decide = (task: Task, caller: Caller, state: string, questions: Record<string, Question>) => core.run<Record<string, Decision>>(task, caller, {
    input: { state, questions },
    estimate: (s) => tokenCost(s.model, guessTokens(state + JSON.stringify(questions))),
    run: async (s, http) => {
      const a = await http({ method: "POST", path: "/v2/systemone", json: { model: s.model, state, questions } });
      const r = await readJson<{ answers: Record<string, Decision>; usage: { input_tokens: number } }>(a);
      if (Object.keys(questions).some((k) => !r.answers?.[k])) throw new RouterError("bad_answer", "A question was left unanswered.", { requestId: a.requestId });
      return { value: r.answers, credits: tokenCost(s.model, r.usage.input_tokens), requestId: a.requestId };
    },
  });

  /** Text in, text out, paid by the character. */
  const words = (task: Task, caller: Caller, text: string, input: unknown, path: string, body: (s: Step) => object, pick: (r: Record<string, string | null>) => string | null | undefined): Promise<Result<string>> => {
    need(text.trim() && text.length <= 1000, "Send between 1 and 1,000 characters.");
    return core.run<string>(task, caller, {
      input, estimate: (s) => charCost(s.model, text.length),
      run: async (s, http) => {
        const a = await http({ method: "POST", path, json: body(s) });
        const r = await readJson<Record<string, string | null>>(a);
        const value = pick(r);
        if (!value) throw new RouterError("bad_answer", "Nothing came back.", { requestId: a.requestId });
        return { value, credits: charCost(s.model, text.length), requestId: r.request_id ?? a.requestId };
      },
    });
  };

  /** One step of a longer job. The money for the whole job is counted when it is created. */
  const once = <T>(task: Task, caller: Caller, credits: number, run: (http: Http, s: Step) => Promise<T>) =>
    core.run<T>(task, caller, { input: null, estimate: () => credits, run: async (s, http) => ({ value: await run(http, s), credits }) });

  return {
    status: () => core.status(),
    get mode() { return core.mode; },

    // ---- hearing ----
    /** Up to 30 seconds of speech in any mix of languages. */
    hear(audio: Audio, caller: Caller, o: { language?: Language; words?: string[] } = {}) {
      need(audio.bytes.length > 0 && (audio.seconds ?? 0) <= 30, "Send between 1 and 30 seconds of sound.");
      const seconds = audio.seconds ?? 30;
      return core.run<{ text: string; language: Language | null }>("hear", caller, {
        input: null, estimate: (s) => minuteCost(s.model, seconds),
        run: async (s, http) => {
          const form = new FormData();
          form.append("file", blob(audio), `speech.${ending(audio.mime)}`);
          form.append("model", s.model);
          form.append("mode", "codemix");
          form.append("language_code", o.language ? toSarvam(o.language) : "unknown");
          for (const w of (o.words ?? []).slice(0, 50)) form.append("keyterms", w);
          const a = await http({ method: "POST", path: "/speech-to-text", form });
          const r = await readJson<{ request_id: string | null; transcript: string; language_code: string | null }>(a);
          let language: Language | null = null;
          try { if (r.language_code) language = toLanguage(r.language_code); } catch { /* a language we do not speak back yet */ }
          return { value: { text: (r.transcript ?? "").trim(), language }, credits: minuteCost(s.model, seconds), requestId: r.request_id ?? a.requestId };
        },
      });
    },

    /** A long, messy account, written the way the person meant it. `rules` can ask for JSON made from the whole of it. */
    catchUp(audio: Audio, caller: Caller, o: { language?: Language; vocabulary?: { word: string; sounds_like?: string[] }[]; rules?: string } = {}) {
      need(audio.bytes.length > 0 && (audio.seconds ?? 0) <= 30, "Send between 1 and 30 seconds of sound.");
      return core.run<{ heard: string; text: string; output: string | null }>("catch_up", caller, {
        input: null, estimate: (s) => minuteCost(s.model, audio.seconds ?? 30),
        run: async (s, http) => {
          const form = new FormData();
          form.append("file", blob(audio), `note.${ending(audio.mime)}`);
          form.append("model", s.model);
          form.append("mode", "codemix");
          form.append("language_code", o.language ? toSarvam(o.language, "dictate") : "auto");
          if (o.vocabulary?.length) form.append("vocabulary", JSON.stringify(o.vocabulary.slice(0, 1000)));
          if (o.rules) form.append("output_rules", o.rules);
          const a = await http({ method: "POST", path: "/v2/dictate", form });
          const r = await readJson<{ request_id: string; transcript: string; text: string; usage: { audio_duration_s: number }; output?: { text: string | null } }>(a);
          return { value: { heard: r.transcript, text: r.text, output: r.output?.text ?? null }, credits: minuteCost(s.model, r.usage.audio_duration_s), requestId: r.request_id };
        },
      });
    },

    // ---- thinking ----
    /** Turns what was said into data of a fixed shape. */
    structureLog<T>(p: Prompt & { name: string; schema: object }, caller: Caller) {
      return chat<T>("structure_log", caller, { ...p, maxTokens: p.maxTokens ?? 1500, schema: { name: p.name, schema: p.schema }, think: "low" }, json<T>);
    },
    /** A short spoken-style answer. */
    coachReply: (p: Prompt, caller: Caller) => chat("coach_reply", caller, { ...p, maxTokens: p.maxTokens ?? 220 }, (t) => t),
    /** One agent's proposal for the plan, in a fixed shape. */
    coachPropose<T>(p: Prompt & { name: string; schema: object }, caller: Caller) {
      return chat<T>("coach_propose", caller, { ...p, maxTokens: p.maxTokens ?? 2000, schema: { name: p.name, schema: p.schema }, think: "low" }, json<T>);
    },
    /** What is on the plate. */
    readPlate<T>(image: { base64: string; mime: string }, p: Omit<Prompt, "messages"> & { ask: string; name: string; schema: object }, caller: Caller) {
      need(image.base64.length < 6_000_000, "That photo is too large.");
      return chat<T>("read_plate", caller, { system: p.system, messages: [{ role: "user", content: p.ask }], maxTokens: p.maxTokens ?? 1000, image, schema: { name: p.name, schema: p.schema } }, json<T>);
    },
    checkSafety: (state: string, questions: Record<string, Question>, caller: Caller) => decide("check_safety", caller, state, questions),
    saidOrGuessed: (state: string, questions: Record<string, Question>, caller: Caller) => decide("said_or_guessed", caller, state, questions),
    /** Vectors for finding the nearest exercise, food or past day. */
    embed(texts: string[], caller: Caller, use: "query" | "document" = "query") {
      need(texts.length > 0 && texts.length <= 64, "Send between 1 and 64 texts.");
      return core.run<number[][]>("embed", caller, {
        input: { texts, use }, estimate: (s) => tokenCost(s.model, guessTokens(texts.join("")) + texts.length * 12),
        run: async (s, http) => {
          const input = texts.map((t) => (use === "query" ? `task: search result | query: ${t}` : `title: none | text: ${t}`));
          const a = await http({ method: "POST", path: "/v2/embeddings", json: { model: s.model, input } });
          const r = await readJson<{ data: { index: number; embedding: number[] }[]; usage: { prompt_tokens: number } }>(a);
          if (r.data?.length !== texts.length) throw new RouterError("bad_answer", "Some texts have no vector.", { requestId: a.requestId });
          return { value: [...r.data].sort((x, y) => x.index - y.index).map((d) => d.embedding), credits: tokenCost(s.model, r.usage.prompt_tokens), requestId: a.requestId };
        },
      });
    },

    // ---- speaking and languages ----
    /** `voice` is the newer voice, `backup` the nearest one in the older model. */
    speak(text: string, caller: Caller, o: { language: Language; voice: string; backup: string; pace?: number }) {
      need(text.trim() && text.length <= 1000, "Send between 1 and 1,000 characters.");
      return core.run<Speech>("speak", caller, {
        input: { text, ...o }, estimate: (s) => charCost(s.model, text.length),
        run: async (s, http) => {
          const a = await http({ method: "POST", path: "/text-to-speech", json: { text, model: s.model, language_code: toSarvam(o.language), speaker: s.model.includes("v4") ? o.voice : o.backup, pace: o.pace ?? 1, output_audio_codec: "mp3" } });
          const r = await readJson<{ request_id: string | null; audios: string[] }>(a);
          if (!r.audios?.[0]) throw new RouterError("bad_answer", "No sound came back.", { requestId: a.requestId });
          return { value: { base64: r.audios[0], mime: "audio/mpeg" }, credits: charCost(s.model, text.length), requestId: r.request_id ?? a.requestId };
        },
      });
    },
    translate: (text: string, to: Language, caller: Caller, from?: Language) =>
      words("translate", caller, text, { text, to, from }, "/translate", (s) => ({ input: text, model: s.model, source_language_code: from ? toSarvam(from) : "auto", target_language_code: toSarvam(to), mode: s.model === "mayura:v1" ? "modern-colloquial" : "formal" }), (r) => r.translated_text),
    transliterate: (text: string, from: Language, to: Language, caller: Caller) =>
      words("transliterate", caller, text, { text, from, to }, "/transliterate", () => ({ input: text, source_language_code: toSarvam(from), target_language_code: toSarvam(to) }), (r) => r.transliterated_text),
    detectLanguage: (text: string, caller: Caller) =>
      words("detect_language", caller, text, text, "/text-lid", () => ({ input: text }), (r) => r.language_code),

    // ---- documents ----
    /** Starts reading a lab report or diet chart. Ask `documentStatus` every 5 seconds, then fetch `documentResult`. */
    readDocument(file: { bytes: Uint8Array; mime: string }, pages: number, caller: Caller, o: { language?: Language; handwritten?: boolean } = {}) {
      need(pages >= 1 && pages <= 20, "Send between 1 and 20 pages.");
      return once<{ jobId: string }>("read_document", caller, pages * PAGE_COST, async (http, s) => {
        const form = new FormData();
        form.append("file", blob(file), `page.${ending(file.mime)}`);
        form.append("model", s.model);
        form.append("output_format", "md");
        form.append("content_type", o.handwritten ? "handwritten" : "mixed");
        if (o.language) form.append("language", toSarvam(o.language));
        return { jobId: (await readJson<{ job_id: string }>(await http({ method: "POST", path: "/doc-ai/v1/job/parse", form }))).job_id };
      });
    },
    documentStatus: (jobId: string, caller: Caller) => once<{ status: string; done: number; total: number }>("read_document", caller, 0, async (http) => {
      const r = await readJson<{ status: string; usage?: { pages_processed?: number; pages_total?: number } }>(await http({ method: "GET", path: `/doc-ai/v1/job/${encodeURIComponent(jobId)}/status` }));
      return { status: r.status, done: r.usage?.pages_processed ?? 0, total: r.usage?.pages_total ?? 0 };
    }),
    documentResult: (jobId: string, caller: Caller) => once<unknown>("read_document", caller, 0, async (http) =>
      readJson(await http({ method: "GET", path: `/doc-ai/v1/job/${encodeURIComponent(jobId)}/results` }))),

    // ---- lent voices and dubbing ----
    makeVoice(sample: Audio, name: string, language: Language, consent: Consent, caller: Caller) {
      agreed(consent);
      return once<{ voiceId: string }>("make_voice", caller, 0, async (http) => {
        const form = new FormData();
        form.append("file", blob(sample), `voice.${ending(sample.mime)}`);
        form.append("name", name);
        form.append("language", toSarvam(language));
        return { voiceId: (await readJson<{ data: { voice_id: string } }>(await http({ method: "POST", path: "/voices/create", form }))).data.voice_id };
      });
    },
    speakAs(text: string, voiceId: string, language: Language, consent: Consent, caller: Caller) {
      agreed(consent);
      need(text.trim() && text.length <= 1000, "Send between 1 and 1,000 characters.");
      return core.run<Speech>("speak_as", caller, {
        input: { text, voiceId, language }, estimate: (s) => charCost(s.model, text.length),
        run: async (s, http) => {
          const form = new FormData();
          for (const [k, v] of Object.entries({ voice_id: voiceId, text, language_code: toSarvam(language), output_audio_codec: "mp3" })) form.append(k, v);
          const a = await http({ method: "POST", path: "/voices/clone", form });
          const r = await readJson<{ audio_b64: string; request_id: string }>(a);
          return { value: { base64: r.audio_b64, mime: "audio/mpeg" }, credits: charCost(s.model, text.length), requestId: r.request_id };
        },
      });
    },
    /** Makes the job and gives an address to upload the clip to. Costs 40 for each minute in each language. */
    dubClip(seconds: number, from: Language, to: Language[], caller: Caller) {
      need(seconds > 0 && seconds <= 60 && to.length > 0 && to.length <= 4, "Use a clip of up to a minute, in up to four languages.");
      return once<{ jobId: string; uploadUrl: string | null }>("dub_clip", caller, minuteCost("dubbing", seconds) * to.length, async (http) => {
        const r = await readJson<{ data: { job_id: string; upload_url: string | null } }>(await http({ method: "POST", path: "/dubbing/jobs", json: { src_lang: toSarvam(from), target_langs: to.map((l) => toSarvam(l)), voice_cloning: false, editor_flow: false } }));
        return { jobId: r.data.job_id, uploadUrl: r.data.upload_url };
      });
    },
    startDub: (jobId: string, caller: Caller) => once<{ status: string }>("dub_clip", caller, 0, async (http) =>
      ({ status: (await readJson<{ data: { status: string } }>(await http({ method: "POST", path: `/dubbing/jobs/${encodeURIComponent(jobId)}/start`, json: {} }))).data.status })),
    dubStatus: (jobId: string, caller: Caller) => once<{ status: string; progress: number }>("dub_clip", caller, 0, async (http) => {
      const { data } = await readJson<{ data: { status: string; progress: number } }>(await http({ method: "GET", path: `/dubbing/jobs/${encodeURIComponent(jobId)}/live-status` }));
      return { status: data.status, progress: data.progress };
    }),

    // ---- agents ----
    /** An evening phone call from a voice agent made on Sarvam's platform. Only to someone who asked for it. */
    callCheckIn(phone: string, variables: Record<string, string>, consent: Consent, place: AgentPlace | undefined, caller: Caller) {
      agreed(consent);
      need(/^\+91\d{10}$/.test(phone), "Use an Indian number, written +91 and ten digits.");
      if (!place) throw new RouterError("not_configured", "No voice agent is set up yet.");
      // Five minutes are set aside. The real length is only known on Sarvam's side.
      return once<{ attemptId: string }>("call_checkin", caller, minuteCost("outbound-call", 300), async (http) => {
        const r = await readJson<{ attempt_id: string }>(await http({
          method: "POST", url: `https://apps.sarvam.ai/api/outbounds/v1/orgs/${encodeURIComponent(place.orgId)}/workspaces/${encodeURIComponent(place.workspaceId)}/outbounds`, headers: { "X-API-Key": place.apiKey },
          json: { app_config: { app_id: place.appId, app_version: place.appVersion, agent_variables: variables, connection_config: { connection_id: place.connectionId, agent_phone_number: place.agentPhone } }, user_config: { user_phone_number: phone } },
        }));
        return { attemptId: r.attempt_id };
      });
    },
    /** Asks a deployed agent for the week's review. The price is not published, so 5 credits are counted. */
    weeklyReview(agentId: string, ask: string, caller: Caller) {
      const base = "https://chat.sarvamclaw.sarvam.ai";
      const headers = { Authorization: `Bearer ${options.apiKey ?? ""}`, "X-Panja-Origin": "managed_agents" };
      return once<string>("weekly_review", caller, 5, async (http) => {
        const { id } = await readJson<{ id: string }>(await http({ method: "POST", url: `${base}/v1/conversations`, headers, json: { agentId } }));
        const a = await http({ method: "POST", url: `${base}/v1/responses`, headers, json: { id, agentId, message: { id: crypto.randomUUID(), role: "user", parts: [{ type: "text", text: ask }] } } });
        const text = (await a.res.text()).split("\n").filter((l) => l.startsWith("data:")).map((l) => { try { return JSON.parse(l.slice(5)) as { type?: string; delta?: string }; } catch { return {}; } })
          .filter((e) => e.type === "text-delta").map((e) => e.delta ?? "").join("");
        if (!text) throw new RouterError("bad_answer", "The agent said nothing.");
        return text;
      });
    },
    /** Kept here so the gap is plain to see. */
    cowork(): never { throw new RouterError("not_available", "Cowork has no public API that we could find."); },
  };
}
export type Router = ReturnType<typeof createRouter>;
