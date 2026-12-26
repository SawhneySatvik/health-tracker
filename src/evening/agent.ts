"use client";
import { resample } from "@/voice/wav";

// The one file that knows Sarvam's voice agent package. It is loaded when a talk starts, and never before.
// The package asks our own server for the address of the talk, so there is no key here. Everything the agent says comes out at `sound`, and nowhere else.

export interface AgentEvents {
  /** The agent's voice: 16 bits, one channel. */
  sound(bytes: Uint8Array, rate: number): void;
  /** This piece of talk is over. */ completed(): void;
  /** The person's words. The agent's own are left out here, and go no further. */ words(words: string): void;
  /** Its side heard someone over its own voice. */ interrupt(): void;
  /** Its side heard someone begin, or stop. */ voice(on: boolean): void;
  /** The agent said goodbye. */ over(): void;
  /** The line was cut. */ lost(): void;
}
export interface Agent { hear(samples: Float32Array, rate: number): void; mute(on: boolean): void; stop(): void }
/** No address was given out. `done`: today's talk has been used. */
export class NoTalk extends Error { constructor(readonly why: "done" | "out" | "closed" | "resting" | "failed") { super(`No talk: ${why}`); } }

const RATE = 16_000, OPEN_BY = 12_000;
/** What our server's no means. */
export function whyNot(said: string): NoTalk["why"] {
  const status = Number(/^\d+/.exec(said)?.[0]);
  return status === 409 ? "done" : status === 401 ? "out" : status === 501 ? "closed" : said.includes('"resting"') ? "resting" : "failed";
}
/** From the microphone to what the agent hears: 16,000 a second, 16 bits. What doesn't fill a whole sample waits for the next piece. */
export function forAgent() {
  let left = new Float32Array(0);
  return (samples: Float32Array, rate: number): Uint8Array => {
    const all = new Float32Array(left.length + samples.length); all.set(left); all.set(samples, left.length);
    const out = resample(all, rate, RATE), bytes = new Uint8Array(out.length * 2), view = new DataView(bytes.buffer);
    left = all.slice(Math.floor((out.length * rate) / RATE)); out.forEach((s, i) => view.setInt16(i * 2, Math.max(-1, Math.min(1, s)) * 0x7fff, true));
    return bytes;
  };
}

/** The package prints the address of the talk, and sometimes the person's words. Neither belongs in anybody's console. */
const LOUD = ["log", "warn", "error"] as const, ITS = /^(\[SDK\]|WebSocket error|Error (processing|handling|in audio)|Failed to parse server|Raw message)/;
export function keepQuiet(): () => void {
  const was = LOUD.map((k) => console[k]);
  LOUD.forEach((k, i) => { console[k] = (...a: unknown[]) => { if (typeof a[0] !== "string" || !ITS.test(a[0])) was[i](...a); }; });
  return () => LOUD.forEach((k, i) => { console[k] = was[i]; });
}

export async function callAgent(on: AgentEvents, language: "English" | "Hindi", signal: AbortSignal): Promise<Agent> {
  const { ConversationAgent, InteractionType } = await import("@sarvam/voice-agents-sdk/browser");
  signal.throwIfAborted();
  const loudAgain = keepQuiet(), make = forAgent(); let send: ((bytes: Uint8Array, n: number) => Promise<void>) | null = null, over = false, no = "", opened!: (yes: boolean) => void;
  // The package's own "are you connected" says yes to a line that is only being opened.
  const open = new Promise<boolean>((ok) => { opened = ok; });
  let live = false;
  const agent = new ConversationAgent({
    apiKey: "", baseUrl: "/api/evening/",
    // Which agent it is, is our server's business. The person is a new nobody every time.
    config: { org_id: "taal", workspace_id: "taal", app_id: "evening", user_identifier_type: "custom", user_identifier: crypto.randomUUID(), interaction_type: InteractionType.CALL, input_sample_rate: RATE, output_sample_rate: RATE, initial_language_name: language as never },
    audioInterface: { start: async (cb) => { send = cb; }, stop: async () => { send = null; }, output: async (bytes, rate) => { if (!over) on.sound(bytes, rate ?? RATE); }, interrupt: () => { if (!over) on.interrupt(); } },
    audioCallback: async (m) => { if (!over && String(m.status) === "completed") on.completed(); },
    transcriptCallback: async (m) => { if (!over && String(m.role) !== "bot") on.words(m.content); },
    eventCallback: async (e) => { if (over) return; const type = String(e.type); if (type === "server.event.user_speech_start") on.voice(true); else if (type === "server.event.user_speech_end") on.voice(false); },
    endCallback: async () => { if (!over) { close(); on.over(); } },
    telemetryCallback: (e) => {
      if (e.name === "signed_url_failed") no = (e.properties as { error: string }).error;
      if (e.name === "ws_connected") { live = true; opened(true); }
      if (e.name === "ws_disconnected" || e.name === "ws_error") { opened(false); if (live && !over) { close(); on.lost(); } }
    },
  });
  const close = () => { if (over) return; over = true; send = null; void agent.stop().catch(() => {}).finally(() => setTimeout(loudAgain, 1_000)); };
  // The package never says when a line that wouldn't open has failed, except to nobody.
  const cut = (e: PromiseRejectionEvent) => { if ((e.reason as Error | undefined)?.message === "WebSocket connection error") e.preventDefault(); };
  addEventListener("unhandledrejection", cut); signal.addEventListener("abort", close);
  try {
    await agent.start().catch(() => { throw new NoTalk(whyNot(no)); });
    // It was given up while the address was on its way: the package has opened the line all the same.
    if (over) { await agent.stop(); signal.throwIfAborted(); }
    if (!(await Promise.race([open, new Promise<boolean>((ok) => setTimeout(ok, OPEN_BY, false))])) || signal.aborted) throw new NoTalk("failed");
  } catch (e) { close(); throw e; } finally { setTimeout(() => removeEventListener("unhandledrejection", cut), 1_000); }
  return {
    hear(samples, rate) { const bytes = make(samples, rate); if (send && bytes.length) void send(bytes, bytes.length / 2); },
    mute(m) { if (m) agent.mute(); else agent.unmute(); },
    stop: close,
  };
}
