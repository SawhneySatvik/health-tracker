import { TurnAsk, TurnEvent } from "@/turn";

export type Said = { words: string } | { sound: Uint8Array<ArrayBuffer> };
export type Asks = (ask: Omit<TurnAsk, "words">, said: Said, signal: AbortSignal) => AsyncGenerator<TurnEvent>;

/** Sends one turn and reads the answer as it comes, a line at a time. Lines that make no sense are left out. */
export const askCoach: Asks = async function* (ask, said, signal) {
  const form = new FormData();
  form.set("ask", JSON.stringify("words" in said ? { ...ask, words: said.words } : ask));
  if ("sound" in said) form.set("sound", new Blob([said.sound], { type: "audio/wav" }), "said.wav");
  const r = await fetch("/api/turn", { method: "POST", body: form, signal });
  if (!r.ok || !r.body) throw new Error(`turn ${r.status}`);
  const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
  let text = "";
  for (;;) {
    const { value, done } = await reader.read();
    text += value ?? "";
    const lines = text.split("\n");
    text = done ? "" : lines.pop()!;
    for (const line of lines) { if (!line.trim()) continue; const e = read(line); if (e) yield e; }
    if (done) return;
  }
};
function read(line: string): TurnEvent | null { try { const e = TurnEvent.safeParse(JSON.parse(line)); return e.success ? e.data : null; } catch { return null; } }
