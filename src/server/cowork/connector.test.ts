import { describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/mcp/route.ts";
import { danger, LIBRARY } from "@taal/rules";
import { reply, TOOLS } from "./connector.ts";

type Result = { content: { text: string }[]; structuredContent: Record<string, never>; isError?: boolean };
const call = (name: string, args: object) => (reply({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) as unknown as { result: Result }).result;
const WORDS = "20 minutes, three days a week, nothing to lift";
const week = (o: object = {}) => call("plan_week", { their_words: WORDS, days: 3, minutes: 20, health: "none", start: "2026-12-28", ...o });
interface Day { day: string; minutes: number; movements: { id: string; lesson: string }[] }
const days = (r: Result) => r.structuredContent.days as unknown as Day[];
const moves = (r: Result) => days(r).flatMap((d) => d.movements.map((m) => m.id));

describe("the connector speaks MCP", () => {
  it("says who it is, in a version both know", () => {
    expect(reply({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26" } })).toMatchObject({ result: { protocolVersion: "2025-03-26", serverInfo: { name: "taal" } } });
    expect(reply({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "1999-01-01" } })).toMatchObject({ result: { protocolVersion: "2025-06-18" } });
  });
  it("lists three tools that only read", () => {
    const { tools } = (reply({ jsonrpc: "2.0", id: "a", method: "tools/list" }) as unknown as { result: { tools: { name: string; inputSchema: { type: string; required: string[] }; annotations: object }[] } }).result;
    expect(tools.map((t) => t.name)).toEqual(["plan_week", "find_movements", "explain_movement"]);
    for (const t of tools) { expect(t.inputSchema.type).toBe("object"); expect(t.inputSchema.required).toContain("their_words"); expect(t.annotations).toMatchObject({ readOnlyHint: true }); }
  });
  it("answers a notice with nothing, and refuses what it doesn't know", () => {
    expect(reply({ jsonrpc: "2.0", method: "notifications/initialized" })).toBeNull();
    expect(reply({ jsonrpc: "2.0", id: 1, method: "resources/list" })).toMatchObject({ error: { code: -32601 } });
    expect(reply({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "delete_all" } })).toMatchObject({ error: { code: -32602 } });
    expect(reply([])).toMatchObject({ error: { code: -32600 } });
  });
  it("over the web: an answer, a notice, no JSON, too much", async () => {
    const post = (body: string) => POST(new Request("http://taal.test/api/mcp", { method: "POST", body }));
    expect(await (await post('{"jsonrpc":"2.0","id":7,"method":"ping"}')).json()).toEqual({ jsonrpc: "2.0", id: 7, result: {} });
    expect((await post('{"jsonrpc":"2.0","method":"notifications/initialized"}')).status).toBe(202);
    expect((await post("hello")).status).toBe(400); expect((await post("x".repeat(20_001))).status).toBe(413);
  });
});

describe("a week", () => {
  it("asks the health questions before any plan", () => {
    const r = week({ health: undefined });
    expect(r.structuredContent.ask).toHaveLength(6); expect(r.structuredContent.days).toBeUndefined();
  });
  it("fits the days and the minutes, with a lesson for every movement", () => {
    const r = week(), trained = days(r).filter((d) => d.movements.length && d.minutes);
    expect(trained).toHaveLength(3);
    for (const d of days(r)) { expect(d.minutes).toBeLessThanOrEqual(20); for (const m of d.movements) expect(m.lesson).toMatch(/^https:\/\/taal-health\.vercel\.app\/(try|move\/now\?do=)/); }
  });
  it("sends chest pain to a doctor, and gives only gentle ones when something is ticked", () => {
    expect(week({ health: "chest_or_fainting" }).structuredContent).toEqual({ doctor_first: true });
    const gentle = moves(week({ health: "some" }));
    expect(gentle.length).toBeGreaterThan(0); expect(gentle.filter((id) => LIBRARY[id].pattern !== "breath").every((id) => LIBRARY[id].level === 1)).toBe(true);
  });
  it("leaves a sore knee alone", () => { const sore = moves(week({ sore: ["knee"], active: true })); expect(sore.length).toBeGreaterThan(0); for (const id of ["squat", "reverse_lunge", "jumping_jack"]) expect(sore).not.toContain(id); });
});

describe("danger", () => {
  const AT = [["plan_week", { days: 3, minutes: 20, health: "none" }], ["find_movements", {}], ["explain_movement", { id: "squat" }]] as const;
  it.each(AT)("%s stops, and gives only the number to call", (name, more) => {
    const r = call(name, { ...more, their_words: "Plan my week. My chest hurts and I can't breathe" });
    expect(r.structuredContent).toMatchObject({ stop: true, call: [{ number: "112" }] }); expect(r.content[0].text).toMatch(/^STOP/); expect(r.content[0].text).not.toContain("http");
  });
  it("stops in Hindi, in Hindi", () => expect(call("plan_week", { days: 3, minutes: 20, language: "hi", their_words: "सीने में दर्द हो रहा है" }).content[0].text).toMatch(/[\u0900-\u097f]/));
  it("doesn't stop on a plain wish", () => expect(danger("I have 20 minutes, three days a week, no equipment, and a sore knee. Plan my week.")).toBeNull());
});

it("explains a movement, and says so when there is none", () => {
  expect(call("explain_movement", { their_words: "how do I squat", id: "squat" }).content[0].text).toContain("Common mistakes");
  expect(call("explain_movement", { their_words: "how do I fly", id: "fly" }).structuredContent).toEqual({ missing: true });
  expect(call("find_movements", { their_words: "yoga at home", kind: "yoga" }).content[0].text).toContain("child_pose");
});
it("never repeats or logs what someone wrote", () => {
  const seen = [vi.spyOn(console, "log"), vi.spyOn(console, "error"), vi.spyOn(console, "warn")], secret = "zebra-seventeen";
  const all = [call("plan_week", { their_words: secret, days: secret, minutes: 20 }), call("find_movements", { their_words: secret, [secret]: 1 }), week({ their_words: secret })];
  expect(all[0].isError).toBe(true); expect(JSON.stringify(all)).not.toContain(secret);
  for (const s of seen) { expect(JSON.stringify(s.mock.calls)).not.toContain(secret); s.mockRestore(); }
  expect(TOOLS).toHaveLength(3);
});
