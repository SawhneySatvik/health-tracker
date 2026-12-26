import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { agentStandin, STANDIN_KEY } from "../../../tests/evening.agent.mjs";
import { createRouter, MemoryBudget, type LogLine, type Options, type TalkAgent } from "../src/index.ts";
import type { Fetch } from "../src/http.ts";

const me = { visitor: "v1", signedIn: true }, agent: TalkAgent = { orgId: "org 1", workspaceId: "ws", appId: "app", apiKey: "AGENT-KEY" };
const says = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status }), fine = () => says({ url: "wss://apps.sarvam.ai/talk?token=SECRET", reference_id: "r" });
function setup(answer: Fetch, more: Partial<Options> = {}) {
  const logs: LogLine[] = [], asked: { url: string; headers: Record<string, string>; method: string }[] = [], budget = new MemoryBudget();
  const r = createRouter({ apiKey: "KEY-abc", budget, log: (l) => logs.push(l), fetch: async (url, init) => { asked.push({ url, headers: init.headers as Record<string, string>, method: init.method }); return answer(url, init); }, ...more });
  return { r, logs, asked, mine: async () => (await budget.spent("v1")).mine };
}
const reason = (p: Promise<unknown>) => p.then(() => "ok", (e) => e.reason);

describe("the address of a talk with an agent", () => {
  it("is asked for with the agent's own key, and two minutes are set aside before it is given out", async () => {
    let during; const s = setup(async () => { during = await s.mine(); return fine(); });
    const t = await s.r.openTalk(agent, 120, me);
    expect(t.address).toBe("wss://apps.sarvam.ai/talk?token=SECRET");
    expect(s.asked).toHaveLength(1); expect(s.asked[0]).toMatchObject({ method: "GET", url: "https://apps.sarvam.ai/api/app-runtime/orgs/org%201/workspaces/ws/apps/app/url?interaction_type=call", headers: { "X-API-Key": "AGENT-KEY" } });
    expect(during).toEqual({ credits: 7, seconds: 120 }); expect(await s.mine()).toEqual({ credits: 7, seconds: 120 });
  });
  it("stays counted in full until someone closes the talk, and then as the minutes that were begun, once", async () => {
    for (const [seconds, credits] of [[0, 0], [1, 3.5], [60, 3.5], [61, 7], [120, 7]]) {
      const s = setup(async () => fine()), { hold } = await s.r.openTalk(agent, 120, me);
      await s.r.closeTalk(hold!, seconds!); await s.r.closeTalk(hold!, 0); expect(await s.mine(), `${seconds} seconds`).toEqual({ credits, seconds });
    }
  });
  it("costs nothing when Sarvam says no, and is not asked for twice", async () => {
    for (const status of [401, 403, 404, 429, 500, 503]) { const s = setup(async () => says({ error: { code: "x" } }, status)); expect(await reason(s.r.openTalk(agent, 120, me)), String(status)).not.toBe("ok"); expect(s.asked).toHaveLength(1); expect(await s.mine()).toEqual({ credits: 0, seconds: 0 }); }
  });
  it("is refused before anything is sent when a limit is reached, and with no agent", async () => {
    const s = setup(async () => fine(), { budget: new MemoryBudget({ total: 6, perDay: { public: 60, building: 60 }, perVisitor: 10, talk: { guest: 600, signedIn: 1500 } }) });
    expect(await reason(s.r.openTalk(agent, 120, me))).toBe("cap_reached"); expect(await reason(s.r.openTalk(undefined, 120, me))).toBe("not_configured"); expect(await reason(s.r.openTalk(agent, 121, me))).toBe("bad_request"); expect(s.asked).toEqual([]);
  });
  it("is only ever an address of Sarvam's, over a safe line", async () => {
    for (const url of ["ws://apps.sarvam.ai/t", "wss://sarvam.ai.example.com/t", "wss://notsarvam.ai/t", "https://apps.sarvam.ai/t", "wss://example.com/?a=sarvam.ai/", "", null]) expect(await reason(setup(async () => says({ url, reference_id: "r" })).r.openTalk(agent, 120, me)), String(url)).toBe("bad_answer");
    for (const url of ["wss://sarvam.ai/t", "wss://a.b-c.sarvam.ai:443/t?x=1", "wss://apps.sarvam.ai?token=1"]) expect(await reason(setup(async () => says({ url, reference_id: "r" })).r.openTalk(agent, 120, me)), url).toBe("ok");
  });
  it("never stands in the log, nor does a key", async () => {
    const s = setup(async () => fine()); await s.r.openTalk(agent, 120, me); const text = JSON.stringify(s.logs);
    expect(s.logs[0]).toMatchObject({ task: "evening_talk", product: "Voice Agents", ok: true, credits: 7, held: true }); expect(text).not.toMatch(/SECRET|KEY|wss/);
  });
  it("is a sample from the stand-in, with nothing set aside", async () => { const t = await createRouter({ mode: "sample" }).openTalk(agent, 120, me); expect(t).toMatchObject({ address: expect.stringMatching(/^ws:\/\/127\.0\.0\.1:3325\/talk\?token=sample-/), hold: null, trace: { sample: true, credits: 0 } }); });

  describe("over a real line, from the agent that stands in", () => {
    let s: Awaited<ReturnType<typeof agentStandin>>; beforeAll(async () => { s = await agentStandin({ talk: async () => {} }); }); afterAll(() => s.close());
    const real: Fetch = async (url, init) => { const r = await fetch(url.replace("https://apps.sarvam.ai/api/app-runtime/", s.base), init as RequestInit), b = await r.json() as { url?: string }; return says({ ...b, url: b.url?.replace(/^ws:\/\/127\.0\.0\.1:\d+/, "wss://apps.sarvam.ai") }, r.status); };
    it("the right key gets one, a wrong key doesn't", async () => {
      expect((await setup(real).r.openTalk({ ...agent, apiKey: STANDIN_KEY }, 120, me)).address).toMatch(/^wss:\/\/apps\.sarvam\.ai\/talk\?token=/);
      expect(await reason(setup(real).r.openTalk(agent, 120, me))).toBe("bad_key");
    });
  });
});
