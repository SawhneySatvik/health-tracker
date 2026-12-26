export type Product =
  | "Saaras" | "Bulbul" | "Dictate" | "Sarvam 105B" | "Sarvam Prism" | "Token Factory"
  | "Mayura / Sarvam Translate" | "Document AI" | "Voice Agents" | "Content Studio" | "Managed Agents" | "Cowork";

export type Task =
  | "hear" | "converse" | "converse_json" | "speak_stream" | "catch_up" | "structure_log" | "coach_reply" | "coach_propose" | "check_safety" | "said_or_guessed"
  | "read_plate" | "embed" | "speak" | "translate" | "transliterate" | "detect_language" | "read_document"
  | "make_voice" | "speak_as" | "delete_voice" | "dub_clip" | "call_checkin" | "evening_talk" | "weekly_review" | "cowork";

/** Limits belong to the account, not to a key or a visitor, so every task on the same limit shares one bucket. */
export type Limit =
  | "stt" | "tts" | "dictate" | "cloning" | "translate" | "chat_sarvam" | "chat_open" | "decide"
  | "doc_parse" | "dubbing" | "voice_agents" | "managed_agents";

export interface Step {
  product: Product; model: string; limit: Limit;
  /** The longest the whole answer may take. */
  timeoutMs: number;
  /** How long an answer usually takes, or for a stream its first piece. With less time than this left, the step isn't started. */
  usualMs: number;
  /** For a stream: the longest wait for its first piece before the next step gets its turn. */
  firstMs?: number;
}

export interface Route {
  /** The first step is the normal one. The rest can do the same job. */
  steps: readonly [Step, ...Step[]];
  /** Tries on each step before moving to the next. */
  attempts: number;
  /** False for anything that would do harm twice, such as a phone call. After a timeout those are never sent again. */
  repeatable: boolean;
  /** 0 means never cached. */
  cacheSeconds: number;
  /** One call that is estimated to cost more than this is refused. */
  maxCredits: number;
}

/** What happened to one call. It never holds what the person said. `sample` means the stand-in answered, not Sarvam. */
export interface Trace {
  task: Task; product: Product; model: string; ms: number; credits: number;
  cached: boolean; fallback: boolean; sample: boolean; requestId?: string;
  /** For a stream: how long until its first piece. */
  firstMs?: number;
}

export interface Result<T> { value: T; trace: Trace }

/** Whose money it is. `public` is for visitors, `building` for our own tests and scripts. */
export type Purse = "public" | "building";

/** Who is asking. `visitor` is a random id, used only for the daily limits. The purse is chosen by the server, never by a request. */
export interface Caller { visitor: string; signedIn?: boolean; purse?: Purse }

/** Every call takes these. Both times are timestamps in milliseconds, on the same clock as Date.now(). */
export interface CallOptions {
  /** Stops the call: the request ends, and the money is settled. */
  signal?: AbortSignal;
  /** Nothing goes on past this: no wait, no retry, no fallback, no stream. */
  deadline?: number;
  /** The answer, or the first piece of a stream, has to be there by now. What follows may run on until `deadline`. */
  firstBy?: number;
}

export interface Audio { bytes: Uint8Array; mime: string; /** Length, if known. Otherwise 30 seconds are charged. */ seconds?: number }
export interface Speech { base64: string; mime: string }
