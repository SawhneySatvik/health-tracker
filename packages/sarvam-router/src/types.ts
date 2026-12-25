export type Product =
  | "Saaras" | "Bulbul" | "Dictate" | "Sarvam 105B" | "Sarvam Prism" | "Token Factory"
  | "Mayura / Sarvam Translate" | "Document AI" | "Voice Agents" | "Content Studio" | "Managed Agents" | "Cowork";

export type Task =
  | "hear" | "catch_up" | "structure_log" | "coach_reply" | "coach_propose" | "check_safety" | "said_or_guessed"
  | "read_plate" | "embed" | "speak" | "translate" | "transliterate" | "detect_language" | "read_document"
  | "make_voice" | "speak_as" | "dub_clip" | "call_checkin" | "weekly_review" | "cowork";

/** Limits belong to the account, not to a key or a visitor, so every task on the same limit shares one bucket. */
export type Limit =
  | "stt" | "tts" | "dictate" | "cloning" | "translate" | "chat_sarvam" | "chat_open" | "decide"
  | "doc_parse" | "dubbing" | "voice_agents" | "managed_agents";

export interface Step { product: Product; model: string; limit: Limit; timeoutMs: number }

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

/** What happened to one call. It never holds what the person said. */
export interface Trace {
  task: Task; product: Product; model: string; ms: number; credits: number;
  cached: boolean; fallback: boolean; sample: boolean; requestId?: string;
}

export interface Result<T> { value: T; trace: Trace }

/** Who is asking. `visitor` is a random id, used only for the daily cap. The owner, running a script, has no visitor cap. */
export interface Caller { visitor: string; owner?: true }

export interface Audio { bytes: Uint8Array; mime: string; /** Length, if known. Otherwise 30 seconds are charged. */ seconds?: number }
export interface Speech { base64: string; mime: string }
