import type { z } from "zod";
import { HomeAsk, HomeEvent } from "@/home-turn";
import type { SetupAsk } from "@/setup-turn";
import { TurnAsk, TurnEvent } from "@/turn";

export type Said = { words: string } | { sound: Uint8Array<ArrayBuffer> };
export type Asks = (ask: Omit<TurnAsk, "words">, said: Said, signal: AbortSignal) => AsyncGenerator<TurnEvent>;
export type HomeAsks = (ask: Omit<HomeAsk, "words">, said: Said, signal: AbortSignal) => AsyncGenerator<HomeEvent>;

/** Sends one turn and reads the answer as it comes, a line at a time. Lines that make no sense are left out. */
async function* send<E>(url: string, shape: z.ZodType<E>, ask: object, said: Said, signal: AbortSignal): AsyncGenerator<E> {
  const form = new FormData();
  form.set("ask", JSON.stringify("words" in said ? { ...ask, words: said.words } : ask));
  if ("sound" in said) form.set("sound", new Blob([said.sound], { type: "audio/wav" }), "said.wav");
  const r = await fetch(url, { method: "POST", body: form, signal });
  if (!r.ok || !r.body) throw new Error(`turn ${r.status}`);
  const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
  let text = "";
  for (;;) {
    const { value, done } = await reader.read();
    text += value ?? "";
    const lines = text.split("\n");
    text = done ? "" : lines.pop()!;
    for (const line of lines) { if (!line.trim()) continue; const e = read(shape, line); if (e) yield e; }
    if (done) return;
  }
}
function read<E>(shape: z.ZodType<E>, line: string): E | null { try { const e = shape.safeParse(JSON.parse(line)); return e.success ? e.data : null; } catch { return null; } }
/** A turn in the middle of a lesson. */
export const askCoach: Asks = (ask, said, signal) => send("/api/turn", TurnEvent, ask, said, signal);
/** A turn at home: telling the day, changing the plan, asking something. */
export const askHome: HomeAsks = (ask, said, signal) => send("/api/home", HomeEvent, ask, said, signal);
/** One answer to a setup question. */
export const askSetup = (ask: Omit<SetupAsk, "words">, said: Said, signal: AbortSignal): AsyncGenerator<HomeEvent> => send("/api/setup", HomeEvent, ask, said, signal);
