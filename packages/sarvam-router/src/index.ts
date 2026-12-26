import { asOneObject, charge, fromOneObject, readTalk, toMessages, toTools, type Said, type Talk, type ToolCall, type Usage } from "./converse.ts";
import { RouterError } from "./errors.ts";
import { readBytes, readJson } from "./http.ts";
import { toLanguage, toSarvam, type Language } from "./languages.ts";
import type { Hold } from "./budget.ts";
import { begunMinutesCost, charCost, guessSeconds, guessTokens, minuteCost, PAGE_COST, tokenCost } from "./pricing.ts";
import { Core, type Bill, type Http, type Options } from "./router.ts";
import { ROUTES } from "./routes.ts";
import { inSamples, SOUND, SPEECH_RATE, type Spoken } from "./sound.ts";
import type { Audio, Caller, CallOptions, Result, Speech, Step, Task } from "./types.ts";
import { until } from "./watch.ts";

export { CAPS, capsFrom, FileBudget, MemoryBudget, type Budget, type Caps, type Cost, type Hold, type Spent } from "./budget.ts";
export type { Said, Talk, Tool, ToolCall, Turn } from "./converse.ts";
export { RouterError, whyResting, type LimitReached, type Reason } from "./errors.ts";
export { LANGUAGES, toLanguage, toSarvam, type Language } from "./languages.ts";
export { MemoryLimits, type RateLimits } from "./limiter.ts";
export { ROUTES } from "./routes.ts";
export type { LogLine, Mode, Options } from "./router.ts";
export type { Spoken } from "./sound.ts";
export { standIn, type Act, type Mood, type Part, type Script, type StandIn } from "./standin.ts";
export type { Audio, Caller, CallOptions, Limit, Product, Purse, Result, Speech, Task, Trace } from "./types.ts";

export interface Message { role: "user" | "assistant"; content: string }
export interface Prompt { system: string; messages: Message[]; maxTokens?: number }
/** A prompt whose answer is JSON of a fixed shape. */
export interface Shaped extends Prompt { name: string; schema: object }
/** A yes or no question, one choice from several, or a place on a scale. */
export type Question =
  | { type: "noul"; instructions: string; criteria?: { true: string; false: string } }
  | { type: "choice"; instructions?: string; criteria: Record<string, string> }
  | { type: "score"; instructions?: string; criteria: string[] };
export interface Decision { noul?: number; choice?: string; score?: number; confidence?: number; probabilities?: Record<string, number> | number[] }
/** Whose voice it is, and when they agreed. Without it no voice is made or used. */
export interface Consent { speaker: string; agreedAt: string }
/** A voice agent made on Sarvam's platform, for a talk inside a page. The key is the platform's own, not the one for the models. */
export interface TalkAgent { orgId: string; workspaceId: string; appId: string; apiKey: string }
export interface AgentPlace { orgId: string; workspaceId: string; apiKey: string; appId: string; appVersion: number; connectionId: string; agentPhone: string }

const blob = (a: { bytes: Uint8Array; mime: string }) => new Blob([a.bytes as Uint8Array<ArrayBuffer>], { type: a.mime.split(";")[0] });
const ending = (mime: string) => ({ "audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "m4a", "audio/mpeg": "mp3", "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg" })[mime.split(";")[0]!] ?? "wav";
const need = (ok: unknown, message: string) => { if (!ok) throw new RouterError("bad_request", message); };
const agreed = (c: Consent | undefined) => { if (!c?.speaker?.trim() || Number.isNaN(Date.parse(c.agreedAt))) throw new RouterError("consent_needed", "The speaker has to agree first."); };

/** How the words are written down. `mixed`: English words in English letters, the rest in their own script. `native`: all in its own script. `latin`: all in English letters. */
export type Written = "mixed" | "native" | "latin";
const WRITTEN = { mixed: "codemix", native: "transcribe", latin: "translit" } as const;

interface ChatAnswer { id: string; choices: { finish_reason: string; message: { content: string | null } }[]; usage?: Usage }

/** The one door to Sarvam. Ask for a task. Models, limits, retries, fallbacks and money are its business. */
export function createRouter(options: Options = {}) {
  const core = new Core(options);

  /** A task with one answer. `run` returns it, and puts the real cost on the bill if it learns it. */
  const ask = <T>(task: Task, caller: Caller, o: CallOptions, job: { input?: unknown; credits: (s: Step) => number; seconds?: number; run: (s: Step, http: Http, bill: Bill) => Promise<T> }) =>
    core.run<T>(task, caller, { ...job, run: async (s, http, bill, give) => give(await job.run(s, http, bill)) }, o);

  const chat = <T>(task: Task, caller: Caller, p: { messages: object[]; text: string; maxTokens: number; image?: boolean; schema?: { name: string; schema: object }; think?: "low" }, parse: (text: string) => T, o: CallOptions) =>
    ask<T>(task, caller, o, {
      input: p,
      // An image is counted as 1,500 tokens.
      credits: (s) => tokenCost(s.model, guessTokens(p.text) + (p.image ? 1500 : 0), p.maxTokens),
      run: async (s, http, bill) => {
        const a = await http({ method: "POST", path: "/v2/chat/completions", json: {
          model: s.model, messages: p.messages, max_tokens: p.maxTokens, temperature: p.schema ? 0 : 0.5,
          ...(p.think ? { reasoning_effort: p.think } : {}),
          ...(p.schema ? { response_format: { type: "json_schema", json_schema: { ...p.schema, strict: true } } } : {}),
        } });
        const r = await readJson<ChatAnswer>(a);
        charge(bill, s.model, r.usage);
        bill.requestId ??= r.id;
        const content = r.choices?.[0]?.message?.content?.trim();
        if (!content || r.choices[0]!.finish_reason === "length") throw new RouterError("bad_answer", "The answer came back empty or cut off.", { requestId: a.requestId });
        return parse(content);
      },
    });
  const json = <T>(text: string): T => { try { return JSON.parse(text) as T; } catch { throw new RouterError("bad_answer", "The answer was not valid JSON."); } };
  const prompt = (p: Prompt, usual: number) => ({ messages: [{ role: "system", content: p.system }, ...p.messages], text: p.system + p.messages.map((m) => m.content).join(""), maxTokens: p.maxTokens ?? usual });
  const shaped = <T>(task: Task, p: Shaped, caller: Caller, usual: number, o: CallOptions) => chat<T>(task, caller, { ...prompt(p, usual), schema: { name: p.name, schema: p.schema }, think: "low" }, json<T>, o);

  const decide = (task: Task, caller: Caller, state: string, questions: Record<string, Question>, o: CallOptions) => ask<Record<string, Decision>>(task, caller, o, {
    input: { state, questions },
    credits: (s) => tokenCost(s.model, guessTokens(state + JSON.stringify(questions))),
    run: async (s, http, bill) => {
      const a = await http({ method: "POST", path: "/v2/systemone", json: { model: s.model, state, questions } });
      if (task === "check_safety" && a.standIn && !options.allowFakeSafety) throw new RouterError("not_real", "Only Sarvam may say that someone is safe.");
      const r = await readJson<{ answers: Record<string, Decision>; usage?: { input_tokens?: number } }>(a);
      charge(bill, s.model, { prompt_tokens: r.usage?.input_tokens, completion_tokens: 0 });
      if (Object.keys(questions).some((k) => !r.answers?.[k])) throw new RouterError("bad_answer", "A question was left unanswered.", { requestId: a.requestId });
      return r.answers;
    },
  });

  /** Text in, text out, paid by the character. */
  const words = (task: Task, caller: Caller, text: string, input: unknown, path: string, body: (s: Step) => object, pick: (r: Record<string, string | null>) => string | null | undefined, o: CallOptions): Promise<Result<string>> => {
    need(text.trim() && text.length <= 1000, "Send between 1 and 1,000 characters.");
    return ask<string>(task, caller, o, {
      input, credits: (s) => charCost(s.model, text.length),
      run: async (s, http, bill) => {
        const a = await http({ method: "POST", path, json: body(s) });
        const r = await readJson<Record<string, string | null>>(a);
        const value = pick(r);
        if (!value) throw new RouterError("bad_answer", "Nothing came back.", { requestId: a.requestId });
        bill.requestId = r.request_id ?? a.requestId;
        return value;
      },
    });
  };

  /** One step of a longer job. The money for the whole job is counted when it is created. */
  const once = <T>(task: Task, caller: Caller, credits: number, run: (http: Http, s: Step) => Promise<T>, o: CallOptions = {}) =>
    ask<T>(task, caller, o, { credits: () => credits, run: (s, http) => run(http, s) });

  const heard = (audio: Audio) => {
    need(audio.bytes.length > 0 && (audio.seconds ?? 0) <= 30, "Send between 1 and 30 seconds of sound.");
    return audio.seconds ?? 30;
  };

  return {
    /** What is ready, resting or untested, and what has been spent. */
    status: () => core.status(),
    /** Credits so far, and what one visitor has used today. */
    spent: (visitor?: string) => core.budget.spent(visitor),
    get mode() { return core.mode; },

    // ---- hearing ----
    /** Up to 30 seconds of speech in any mix of languages. Gives the words, and the language most of it was in. */
    hear(audio: Audio, caller: Caller, o: { language?: Language; words?: string[]; written?: Written } & CallOptions = {}) {
      const seconds = heard(audio);
      return ask<{ text: string; language: Language | null }>("hear", caller, o, {
        credits: (s) => minuteCost(s.model, seconds), seconds,
        run: async (s, http, bill) => {
          const form = new FormData();
          form.append("file", blob(audio), `speech.${ending(audio.mime)}`);
          form.append("model", s.model);
          form.append("mode", WRITTEN[o.written ?? "mixed"]);
          form.append("language_code", o.language ? toSarvam(o.language) : "unknown");
          // One field with a list in it. Sarvam takes 50 of at most 64 letters.
          const terms = (o.words ?? []).filter((w) => w.trim() && w.length <= 64).slice(0, 50);
          if (terms.length) form.append("keyterms", JSON.stringify(terms));
          const a = await http({ method: "POST", path: "/speech-to-text", form });
          const r = await readJson<{ request_id: string | null; transcript: string; language_code: string | null }>(a);
          bill.requestId = r.request_id ?? a.requestId;
          let language: Language | null = o.language ?? null;
          try { if (r.language_code) language = toLanguage(r.language_code); } catch { language = null; /* a language we do not speak back yet */ }
          return { text: (r.transcript ?? "").trim(), language };
        },
      });
    },

    /** A long, messy account, written the way the person meant it. `rules` can ask for JSON made from the whole of it. */
    catchUp(audio: Audio, caller: Caller, o: { language?: Language; vocabulary?: { word: string; sounds_like?: string[] }[]; rules?: string } & CallOptions = {}) {
      const seconds = heard(audio);
      return ask<{ heard: string; text: string; output: string | null }>("catch_up", caller, o, {
        credits: (s) => minuteCost(s.model, seconds), seconds,
        run: async (s, http, bill) => {
          const form = new FormData();
          form.append("file", blob(audio), `note.${ending(audio.mime)}`);
          form.append("model", s.model);
          form.append("mode", "codemix");
          form.append("language_code", o.language ? toSarvam(o.language, "dictate") : "auto");
          if (o.vocabulary?.length) form.append("vocabulary", JSON.stringify(o.vocabulary.slice(0, 1000)));
          if (o.rules) form.append("output_rules", o.rules);
          const a = await http({ method: "POST", path: "/v2/dictate", form });
          const r = await readJson<{ request_id: string; transcript: string; text: string; usage: { audio_duration_s: number }; output?: { text: string | null } }>(a);
          Object.assign(bill, { credits: minuteCost(s.model, r.usage.audio_duration_s), seconds: r.usage.audio_duration_s, requestId: r.request_id });
          return { heard: r.transcript, text: r.text, output: r.output?.text ?? null };
        },
      });
    },

    // ---- live talk ----
    /**
     * One reply in a conversation, as it is made: words, and tool calls the moment each is whole. It starts at once, read or not.
     * A failure before the first piece tries the other model. After it, the failure is thrown, and what was said stands.
     */
    converse(p: Talk, caller: Caller, o: CallOptions = {}) {
      const tools = toTools(p.tools ?? []), messages = toMessages(p), max = p.maxTokens ?? 300;
      const size = guessTokens(JSON.stringify([messages, tools]));
      let why: "done" | "length" = "done";
      return core.stream<Exclude<Said, { is: "end" }>, Extract<Said, { is: "end" }>>("converse", caller, {
        credits: (s) => tokenCost(s.model, size, max),
        run: async (s, http, bill, give) => {
          const a = await http({ method: "POST", path: "/v2/chat/completions", json: { model: s.model, messages, max_tokens: max, temperature: 0.5, stream: true, stream_options: { include_usage: true }, ...(tools.length ? { tools, tool_choice: "auto" } : {}) } });
          why = await readTalk(a, s.model, bill, give);
        },
      }, o, (trace) => ({ is: "end", why, trace }));
    },
    /** The same question answered as one JSON object. Only for comparing it with tools. */
    converseJson(p: Talk, caller: Caller, o: CallOptions = {}): Promise<Result<{ text: string; calls: ToolCall[] }>> {
      const one = asOneObject(p), messages = toMessages({ ...p, system: one.system });
      return chat("converse_json", caller, { messages, text: JSON.stringify([messages, one.schema]), maxTokens: p.maxTokens ?? 300, schema: { name: "reply", schema: one.schema } }, fromOneObject, o);
    },
    /** What someone wants, in one flat form where every field is filled, and the answer beside it. As quick as talk. */
    understand: <T>(p: Shaped, caller: Caller, o: CallOptions = {}) => chat<T>("converse_json", caller, { ...prompt(p, 260), schema: { name: p.name, schema: p.schema } }, json<T>, o),
    /**
     * Speech as it is made: plain 16-bit sound at 24,000 samples a second, in pieces that can be played one after the other.
     * `voice` is the newer voice. `backup` is the nearest one in the older model: without it there is no second try there.
     */
    speakStream(text: string, voice: { language: Language; voice: string; backup?: string; pace?: number }, caller: Caller, o: CallOptions = {}) {
      need(text.trim() && text.length <= 1000, "Send between 1 and 1,000 characters.");
      const { language, pace = 1 } = voice;
      return core.stream<Extract<Spoken, { is: "sound" }>, Extract<Spoken, { is: "end" }>>("speak_stream", caller, {
        credits: (s) => charCost(s.model, text.length), seconds: guessSeconds(text, pace),
        skip: (s) => !s.model.includes("v4") && !voice.backup,
        run: async (s, http, bill, give) => {
          const a = await http({ method: "POST", path: "/text-to-speech/stream", json: { text, model: s.model, language_code: toSarvam(language), speaker: s.model.includes("v4") ? voice.voice : voice.backup, pace, output_audio_codec: "linear16", speech_sample_rate: SPEECH_RATE } });
          bill.seconds = 0;
          for await (const bytes of inSamples(readBytes(a))) {
            const seconds = bytes.length / 2 / SPEECH_RATE;
            bill.seconds += seconds;
            give({ is: "sound", bytes, mime: SOUND, seconds });
          }
          if (!bill.seconds) throw new RouterError("bad_answer", "No sound came back.", { requestId: a.requestId });
        },
      }, o, (trace) => ({ is: "end", trace }));
    },

    // ---- thinking ----
    /** Turns what was said into data of a fixed shape. */
    structureLog: <T>(p: Shaped, caller: Caller, o: CallOptions = {}) => shaped<T>("structure_log", p, caller, 1500, o),
    /** A short spoken-style answer. */
    coachReply: (p: Prompt, caller: Caller, o: CallOptions = {}) => chat("coach_reply", caller, prompt(p, 220), (t) => t, o),
    /** One agent's proposal for the plan, in a fixed shape. */
    coachPropose: <T>(p: Shaped, caller: Caller, o: CallOptions = {}) => shaped<T>("coach_propose", p, caller, 2000, o),
    /** What is on the plate. */
    readPlate<T>(image: { base64: string; mime: string }, p: Omit<Shaped, "messages"> & { ask: string }, caller: Caller, o: CallOptions = {}) {
      need(image.base64.length < 6_000_000, "That photo is too large.");
      const messages = [{ role: "system", content: p.system }, { role: "user", content: [{ type: "text", text: p.ask }, { type: "image_url", image_url: { url: `data:${image.mime};base64,${image.base64}` } }] }];
      return chat<T>("read_plate", caller, { messages, text: p.system + p.ask, maxTokens: p.maxTokens ?? 1000, image: true, schema: { name: p.name, schema: p.schema } }, json<T>, o);
    },
    /** Throws unless Sarvam itself answered every question. */
    checkSafety: (state: string, questions: Record<string, Question>, caller: Caller, o: CallOptions = {}) => decide("check_safety", caller, state, questions, o),
    saidOrGuessed: (state: string, questions: Record<string, Question>, caller: Caller, o: CallOptions = {}) => decide("said_or_guessed", caller, state, questions, o),
    /** Vectors for finding the nearest exercise, food or past day. */
    embed(texts: string[], caller: Caller, use: "query" | "document" = "query", o: CallOptions = {}) {
      need(texts.length > 0 && texts.length <= 64, "Send between 1 and 64 texts.");
      return ask<number[][]>("embed", caller, o, {
        input: { texts, use }, credits: (s) => tokenCost(s.model, guessTokens(texts.join("")) + texts.length * 12),
        run: async (s, http, bill) => {
          const input = texts.map((t) => (use === "query" ? `task: search result | query: ${t}` : `title: none | text: ${t}`));
          const a = await http({ method: "POST", path: "/v2/embeddings", json: { model: s.model, input } });
          const r = await readJson<{ data: { index: number; embedding: number[] }[]; usage?: Usage }>(a);
          charge(bill, s.model, { prompt_tokens: r.usage?.prompt_tokens, completion_tokens: 0 });
          if (r.data?.length !== texts.length) throw new RouterError("bad_answer", "Some texts have no vector.", { requestId: a.requestId });
          return [...r.data].sort((x, y) => x.index - y.index).map((d) => d.embedding);
        },
      });
    },

    // ---- speaking and languages ----
    /** A whole file at once, for lines that are kept. `voice` is the newer voice, `backup` the nearest one in the older model. */
    speak(text: string, caller: Caller, o: { language: Language; voice: string; backup: string; pace?: number } & CallOptions) {
      need(text.trim() && text.length <= 1000, "Send between 1 and 1,000 characters.");
      const { language, voice, backup, pace = 1 } = o;
      return ask<Speech>("speak", caller, o, {
        input: { text, language, voice, backup, pace }, credits: (s) => charCost(s.model, text.length), seconds: guessSeconds(text, pace),
        run: async (s, http, bill) => {
          const a = await http({ method: "POST", path: "/text-to-speech", json: { text, model: s.model, language_code: toSarvam(language), speaker: s.model.includes("v4") ? voice : backup, pace, output_audio_codec: "mp3" } });
          const r = await readJson<{ request_id: string | null; audios: string[] }>(a);
          if (!r.audios?.[0]) throw new RouterError("bad_answer", "No sound came back.", { requestId: a.requestId });
          bill.requestId = r.request_id ?? a.requestId;
          return { base64: r.audios[0], mime: "audio/mpeg" };
        },
      });
    },
    /**
     * The first translator writes the way a letter is written. It has to be told the language it reads, and refuses to guess, so `from` is always named.
     * The second one, for when the first is down, finds the language itself. Its written tone got more lines wrong than its spoken one, so it keeps that.
     */
    translate: (text: string, to: Language, caller: Caller, from: Language, o: CallOptions = {}) =>
      words("translate", caller, text, { text, to, from }, "/translate", (s) => ({ input: text, model: s.model, target_language_code: toSarvam(to), ...(s.model === "mayura:v1" ? { source_language_code: "auto", mode: "modern-colloquial" } : { source_language_code: toSarvam(from), mode: "formal" }) }), (r) => r.translated_text, o),
    transliterate: (text: string, from: Language, to: Language, caller: Caller, o: CallOptions = {}) =>
      words("transliterate", caller, text, { text, from, to }, "/transliterate", () => ({ input: text, source_language_code: toSarvam(from), target_language_code: toSarvam(to) }), (r) => r.transliterated_text, o),
    detectLanguage: (text: string, caller: Caller, o: CallOptions = {}) =>
      words("detect_language", caller, text, text, "/text-lid", () => ({ input: text }), (r) => r.language_code, o),

    // ---- documents ----
    /** Starts reading a photo or a scan. One page takes about 2 seconds: ask `documentStatus` until it is "completed", then fetch `documentResult`. Sarvam keeps the page for some weeks, and has no way to delete it. */
    readDocument(file: { bytes: Uint8Array; mime: string }, pages: number, caller: Caller, o: { language?: Language; handwritten?: boolean } & CallOptions = {}) {
      need(pages >= 1 && pages <= 20, "Send between 1 and 20 pages.");
      return once<{ jobId: string }>("read_document", caller, pages * PAGE_COST, async (http, s) => {
        const form = new FormData();
        form.append("file", blob(file), `page.${ending(file.mime)}`);
        form.append("model", s.model);
        form.append("output_format", "json");
        form.append("content_type", o.handwritten ? "handwritten" : "mixed");
        if (o.language) form.append("language", toSarvam(o.language));
        return { jobId: (await readJson<{ job_id: string }>(await http({ method: "POST", path: "/doc-ai/v1/job/parse", form }))).job_id };
      }, o);
    },
    documentStatus: (jobId: string, caller: Caller, o: CallOptions = {}) => once<{ status: string; done: number; total: number }>("read_document", caller, 0, async (http) => {
      const r = await readJson<{ status: string; usage?: { pages_processed?: number; pages_total?: number } }>(await http({ method: "GET", path: `/doc-ai/v1/job/${encodeURIComponent(jobId)}/status` }));
      return { status: r.status, done: r.usage?.pages_processed ?? 0, total: r.usage?.pages_total ?? 0 };
    }, o),
    /** As Sarvam sends it: `documents[].pages[].blocks[].text`. It also holds a link to the photo that works for hours, so never pass it on whole. */
    documentResult: (jobId: string, caller: Caller, o: CallOptions = {}) => once<unknown>("read_document", caller, 0, async (http) =>
      readJson(await http({ method: "GET", path: `/doc-ai/v1/job/${encodeURIComponent(jobId)}/results` })), o),

    // ---- lent voices and dubbing ----
    makeVoice(sample: Audio, name: string, language: Language, consent: Consent, caller: Caller, o: CallOptions = {}) {
      agreed(consent);
      return once<{ voiceId: string }>("make_voice", caller, 0, async (http) => {
        const form = new FormData();
        form.append("file", blob(sample), `voice.${ending(sample.mime)}`);
        form.append("name", name);
        form.append("language", toSarvam(language));
        const a = await http({ method: "POST", path: "/voices/create", form }), voiceId = (await readJson<{ data?: { voice_id?: string } }>(a)).data?.voice_id;
        if (!voiceId) throw new RouterError("bad_answer", "No voice came back.", { requestId: a.requestId });
        return { voiceId };
      }, o);
    },
    /** Removes a voice and its sample from Sarvam. One that is no longer there counts as gone. It needs no consent: taking a yes back always works. */
    deleteVoice(voiceId: string, caller: Caller, o: CallOptions = {}) {
      need(voiceId.trim(), "Which voice?");
      return once<{ gone: true }>("delete_voice", caller, 0, async (http) => {
        try { await http({ method: "DELETE", path: `/voices/delete/${encodeURIComponent(voiceId)}` }); }
        catch (e) { if (!(e instanceof RouterError) || e.info.status !== 404) throw e; }
        return { gone: true };
      }, o);
    },
    speakAs(text: string, voiceId: string, language: Language, consent: Consent, caller: Caller, o: CallOptions = {}) {
      agreed(consent);
      need(text.trim() && text.length <= 1000, "Send between 1 and 1,000 characters.");
      return ask<Speech>("speak_as", caller, o, {
        input: { text, voiceId, language }, credits: (s) => charCost(s.model, text.length), seconds: guessSeconds(text),
        run: async (s, http, bill) => {
          const form = new FormData();
          for (const [k, v] of Object.entries({ voice_id: voiceId, text, language_code: toSarvam(language), output_audio_codec: "mp3" })) form.append(k, v);
          const r = await readJson<{ audio_b64: string; request_id: string }>(await http({ method: "POST", path: "/voices/clone", form }));
          bill.requestId = r.request_id;
          return { base64: r.audio_b64, mime: "audio/mpeg" };
        },
      });
    },
    /** Makes the job and gives an address to upload the clip to. Costs 40 for each minute in each language. */
    dubClip(seconds: number, from: Language, to: Language[], caller: Caller, o: CallOptions = {}) {
      need(seconds > 0 && seconds <= 60 && to.length > 0 && to.length <= 4, "Use a clip of up to a minute, in up to four languages.");
      return once<{ jobId: string; uploadUrl: string | null }>("dub_clip", caller, minuteCost("dubbing", seconds) * to.length, async (http) => {
        const r = await readJson<{ data: { job_id: string; upload_url: string | null } }>(await http({ method: "POST", path: "/dubbing/jobs", json: { src_lang: toSarvam(from), target_langs: to.map((l) => toSarvam(l)), voice_cloning: false, editor_flow: false } }));
        return { jobId: r.data.job_id, uploadUrl: r.data.upload_url };
      }, o);
    },
    startDub: (jobId: string, caller: Caller, o: CallOptions = {}) => once<{ status: string }>("dub_clip", caller, 0, async (http) =>
      ({ status: (await readJson<{ data: { status: string } }>(await http({ method: "POST", path: `/dubbing/jobs/${encodeURIComponent(jobId)}/start`, json: {} }))).data.status }), o),
    dubStatus: (jobId: string, caller: Caller, o: CallOptions = {}) => once<{ status: string; progress: number }>("dub_clip", caller, 0, async (http) => {
      const { data } = await readJson<{ data: { status: string; progress: number } }>(await http({ method: "GET", path: `/dubbing/jobs/${encodeURIComponent(jobId)}/live-status` }));
      return { status: data.status, progress: data.progress };
    }, o),

    // ---- agents ----
    /** An evening phone call from a voice agent made on Sarvam's platform. Only to someone who asked for it. */
    callCheckIn(phone: string, variables: Record<string, string>, consent: Consent, place: AgentPlace | undefined, caller: Caller, o: CallOptions = {}) {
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
      }, o);
    },
    /**
     * The address a browser talks to the agent at, good for one talk. `atMost` seconds are set aside, and stay so until `closeTalk`: a talk nobody closes is counted in full.
     * `hold` is null only for a sample.
     */
    async openTalk(agent: TalkAgent | undefined, atMost: number, caller: Caller, o: CallOptions = {}) {
      if (!agent) throw new RouterError("not_configured", "No voice agent is set up yet.");
      need(atMost > 0 && atMost <= 120, "A talk is two minutes at most.");
      let hold: Hold | null = null;
      const { value, trace } = await core.run<{ address: string }>("evening_talk", caller, {
        credits: (s) => begunMinutesCost(s.model, atMost), seconds: atMost, keep: (h) => { hold = h; },
        run: async (_, http, __, give) => {
          const place = [agent.orgId, agent.workspaceId, agent.appId].map(encodeURIComponent);
          const a = await http({ method: "GET", url: `https://apps.sarvam.ai/api/app-runtime/orgs/${place[0]}/workspaces/${place[1]}/apps/${place[2]}/url?interaction_type=call`, headers: { "X-API-Key": agent.apiKey } });
          const { url } = await readJson<{ url?: string }>(a);
          if (!url || !(/^wss:\/\/([\w-]+\.)*sarvam\.ai(:443)?[/?]/.test(url) || (a.standIn && url.startsWith("ws")))) throw new RouterError("bad_answer", "No address for the talk came back.", { requestId: a.requestId });
          give({ address: url });
        },
      }, o);
      return { address: value.address, hold: hold as Hold | null, trace };
    },
    /** Puts the minutes that were begun in the place of what was set aside. A second time does nothing. */
    closeTalk(hold: Hold, seconds: number): Promise<void> { return core.budget.settle(hold, { credits: begunMinutesCost(ROUTES.evening_talk.steps[0].model, seconds), seconds }); },
    /** Asks a deployed agent for the week's review. The price is not published, so 5 credits are counted. */
    weeklyReview(agentId: string, question: string, caller: Caller, o: CallOptions = {}) {
      const base = "https://chat.sarvamclaw.sarvam.ai";
      const headers = { Authorization: `Bearer ${options.apiKey ?? ""}`, "X-Panja-Origin": "managed_agents" };
      return once<string>("weekly_review", caller, 5, async (http) => {
        const { id } = await readJson<{ id: string }>(await http({ method: "POST", url: `${base}/v1/conversations`, headers, json: { agentId } }));
        const a = await http({ method: "POST", url: `${base}/v1/responses`, headers, json: { id, agentId, message: { id: crypto.randomUUID(), role: "user", parts: [{ type: "text", text: question }] } } });
        const text = (await until(a.res.text(), a.signal)).split("\n").filter((l) => l.startsWith("data:")).map((l) => { try { return JSON.parse(l.slice(5)) as { type?: string; delta?: string }; } catch { return {}; } })
          .filter((e) => e.type === "text-delta").map((e) => e.delta ?? "").join("");
        if (!text) throw new RouterError("bad_answer", "The agent said nothing.");
        return text;
      }, o);
    },
    /** Kept here so the gap is plain to see. */
    cowork(): never { throw new RouterError("not_available", "Cowork has no public API that we could find."); },
  };
}
export type Router = ReturnType<typeof createRouter>;
