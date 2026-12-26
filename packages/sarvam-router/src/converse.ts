import { fromStatus, RouterError } from "./errors.ts";
import type { Answer } from "./http.ts";
import { tokenCost } from "./pricing.ts";
import type { Bill } from "./router.ts";
import { readEvents } from "./sse.ts";
import type { Trace } from "./types.ts";

/** Something the model may ask for. `parameters` is a JSON schema for an object. */
export interface Tool { name: string; description: string; parameters: object }
/** What it asked for. The name and the values come from the model: check both before acting on them. */
export interface ToolCall { id: string; name: string; args: Record<string, unknown> }
export type Turn =
  | { role: "user"; content: string }
  | { role: "assistant"; content: string; calls?: ToolCall[] }
  /** What came of a call, for the model to read. */
  | { role: "tool"; callId: string; content: string };
export interface Talk { system: string; messages: Turn[]; tools?: Tool[]; maxTokens?: number }
/** `length` means the answer hit `maxTokens`, so its last sentence may be broken. */
export type Said = { is: "text"; text: string } | { is: "call"; call: ToolCall } | { is: "end"; why: "done" | "length"; trace: Trace };

const bad = (what: string, requestId?: string) => new RouterError("bad_answer", what, { requestId });
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const asObject = (text: string): Record<string, unknown> | undefined => { try { const v: unknown = JSON.parse(text); return isObject(v) ? v : undefined; } catch { return undefined; } };

export const toMessages = (t: Talk): object[] => [{ role: "system", content: t.system }, ...t.messages.map((m) => {
  if (m.role === "tool") return { role: "tool", tool_call_id: m.callId, content: m.content };
  if (m.role === "user" || !m.calls?.length) return { role: m.role, content: m.content };
  return { role: "assistant", content: m.content || null, tool_calls: m.calls.map((c) => ({ id: c.id, type: "function", function: { name: c.name, arguments: JSON.stringify(c.args) } })) };
})];
export const toTools = (tools: Tool[]) => tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.parameters } }));

export interface Usage { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } | null }
/** Puts the real cost on the bill. If Sarvam didn't say, the guess stays. */
export function charge(bill: Bill, model: string, u?: Usage | null) {
  const cost = tokenCost(model, u?.prompt_tokens ?? NaN, u?.completion_tokens ?? NaN, u?.prompt_tokens_details?.cached_tokens ?? 0);
  if (Number.isFinite(cost)) bill.credits = cost;
}

interface CallPiece { index?: number; id?: string | null; function?: { name?: string | null; arguments?: string | object | null } }

/** Puts tool calls together from their pieces, and lets each go the moment it is whole, so the body can move before the talk is over. */
export class Calls {
  private slots: { key: number; id?: string; name: string; args: string; sent: boolean }[] = [];

  add(p: CallPiece): ToolCall[] {
    const at = this.slots.at(-1);
    // Some servers leave the index out. Then a new id, or a name after a finished call, starts the next one.
    const starts = !at || (p.id ? p.id !== at.id : at.sent && !!p.function?.name);
    const key = p.index ?? (starts ? this.slots.length : at.key);
    let slot = this.slots.find((s) => s.key === key);
    const before = slot ? [] : this.whole();
    if (!slot) this.slots.push(slot = { key, name: "", args: "", sent: false });
    slot.id ??= p.id ?? undefined;
    slot.name ||= p.function?.name ?? "";
    const args = p.function?.arguments;
    slot.args += typeof args === "string" ? args : args ? JSON.stringify(args) : "";
    // Nothing can follow a complete object. An empty one may still be a placeholder, so it waits.
    const ready = !slot.sent && slot.name && slot.args.trimEnd().endsWith("}") ? asObject(slot.args) : undefined;
    return ready && Object.keys(ready).length ? [...before, this.send(slot, ready)] : before;
  }
  /** Nothing more is coming. Whatever is still open has to be whole. */
  close(): ToolCall[] {
    const rest = this.whole();
    if (this.slots.some((s) => !s.sent)) throw bad("A tool call could not be read.");
    return rest;
  }
  private whole() {
    return this.slots.flatMap((s) => { const args = s.sent || !s.name ? undefined : asObject(s.args.trim() || "{}"); return args ? [this.send(s, args)] : []; });
  }
  private send(s: Calls["slots"][number], args: Record<string, unknown>): ToolCall {
    s.sent = true;
    return { id: s.id ?? `call-${s.key}`, name: s.name, args };
  }
}

interface Chunk { error?: { code?: string }; usage?: Usage | null; choices?: { delta?: { content?: string | null; tool_calls?: CallPiece[] | null }; finish_reason?: string | null }[] }

/** Reads a streamed answer. Returns why it ended. */
export async function readTalk(a: Answer, model: string, bill: Bill, give: (s: Exclude<Said, { is: "end" }>) => void): Promise<"done" | "length"> {
  const calls = new Calls();
  let why: string | undefined, over = false, any = false;
  const hand = (found: ToolCall[]) => { for (const call of found) { any = true; give({ is: "call", call }); } };
  for await (const data of readEvents(a)) {
    if (data === "[DONE]") { over = true; break; }
    const c = asObject(data) as Chunk | undefined;
    if (!c) throw bad("A piece of the answer could not be read.", a.requestId);
    if (c.error) throw midStream(c.error.code, a.requestId);
    if (c.usage) charge(bill, model, c.usage);
    const choice = c.choices?.[0];
    if (!choice) continue;
    if (choice.delta?.content) { any = true; give({ is: "text", text: choice.delta.content }); }
    for (const p of choice.delta?.tool_calls ?? []) hand(calls.add(p));
    if (choice.finish_reason) { why = choice.finish_reason; if (why !== "length") hand(calls.close()); }
  }
  if (!why && !over) throw new RouterError("cut_off", "The answer stopped part way.", { requestId: a.requestId });
  if (why === "content_filter") throw bad("The answer was held back.", a.requestId);
  hand(calls.close());
  if (!any) throw bad("The answer came back empty.", a.requestId);
  return why === "length" ? "length" : "done";
}
/** An error inside a stream has no status of its own. It may already have been billed, so none is made up. */
function midStream(code: string | undefined, requestId?: string) {
  const { reason, message } = fromStatus(500, code);
  return new RouterError(reason, message, { code, requestId, ...(reason === "resting" ? { limit: "all" as const } : {}) });
}

/** The same choice asked for as one JSON object, to compare with tools. What to do comes before what to say, as in a spoken turn. */
export function asOneObject(t: Talk): { system: string; schema: object } {
  const tools = t.tools ?? [];
  const call = (tool: Tool) => ({ type: "object", additionalProperties: false, required: ["name", "args"], properties: { name: { type: "string", enum: [tool.name] }, args: tool.parameters } });
  return {
    system: `${t.system}\n\nAnswer with one JSON object. "calls" is what to do, in order, and may be empty. "say" is what to tell the person. What you can do:\n${tools.map((x) => `- ${x.name}: ${x.description}`).join("\n")}`,
    schema: { type: "object", additionalProperties: false, required: ["calls", "say"], properties: { calls: { type: "array", items: tools.length === 1 ? call(tools[0]!) : { anyOf: tools.map(call) } }, say: { type: "string" } } },
  };
}
export function fromOneObject(text: string): { text: string; calls: ToolCall[] } {
  const v = asObject(text);
  const calls = v?.calls;
  if (!v || typeof v.say !== "string" || !Array.isArray(calls)) throw bad("The answer was not the object we asked for.");
  return { text: v.say, calls: calls.map((c: unknown, i) => {
    if (!isObject(c) || typeof c.name !== "string" || !isObject(c.args)) throw bad("The answer was not the object we asked for.");
    return { id: `call-${i}`, name: c.name, args: c.args };
  }) };
}
