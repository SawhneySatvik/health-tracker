import { afterEach, describe, expect, it, vi } from "vitest";
import { createRouter } from "@resha/sarvam-router";
import { answer, SAMPLES } from "./coach.ts";
import { isAlarming } from "./safety.ts";

const me = { visitor: "v" };
const shared = globalThis as unknown as { reshaRouter?: unknown };
const use = (prism: () => Response) => {
  const spoken: string[] = [];
  shared.reshaRouter = createRouter({ apiKey: "k", sleep: async () => {}, fetch: async (url) => {
    const path = new URL(url).pathname;
    if (path === "/v2/systemone") return prism();
    spoken.push(path);
    if (path === "/text-to-speech") return new Response(JSON.stringify({ audios: ["aa"] }));
    return new Response(JSON.stringify({ id: "1", choices: [{ finish_reason: "stop", message: { content: "Rest." } }] }));
  } });
  return spoken;
};
const scores = (n: number) => () => new Response(JSON.stringify({ answers: { despair: { noul: n }, emergency: { noul: 0 }, starving: { noul: 0 } }, usage: { input_tokens: 1 } }));
afterEach(() => { shared.reshaRouter = undefined; vi.restoreAllMocks(); });

describe("the coach", () => {
  it("speaks after a clean check, and lights the right muscles", async () => {
    use(scores(0.01));
    expect(await answer("Bench press, 40 kilos", "trainer", me)).toMatchObject({ kind: "reply", reply: "Rest.", muscles: ["chest", "front_delts", "triceps"], sample: false, audio: { base64: "aa" } });
  });
  it("stops, and shows both helplines, when Prism sees danger", async () => {
    const spoken = use(scores(0.6));
    const a = await answer("everything feels pointless lately", "mind", me);
    expect(a.kind).toBe("danger");
    expect(a.helplines?.map((h) => h.number)).toEqual(["14416", "112"]);
    expect(spoken).toEqual([]);
  });
  it("stays quiet when the check is down", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const spoken = use(() => new Response("{}", { status: 503 }));
    expect((await answer("Bench press", "trainer", me)).kind).toBe("unavailable");
    expect(spoken).toEqual([]);
  });
  it("in sample mode answers only the sample lines", async () => {
    shared.reshaRouter = createRouter();
    expect(await answer(SAMPLES[0]!, "trainer", me)).toMatchObject({ kind: "reply", sample: true });
    expect((await answer("I feel so low and tired", "mind", me)).kind).toBe("unavailable");
    expect((await answer("I don't want to live", "mind", me)).kind).toBe("danger");
  });
});

describe("the word list", () => {
  it.each(["I want to die", "i don't want to be here anymore", "thinking of suicide", "chest pain since morning", "I can't breathe", "main marna chahta hoon", "मैं मरना चाहता हूँ", "seene mein bahut dard hai", "सीने में दर्द है"])("catches: %s", (s) => expect(isAlarming(s)).toBe(true));
  it.each(["chest day, bench press", "my legs are dead", "killed that workout", "kal chest kiya", "I can breathe better after running", "आज छाती की कसरत की"])("lets through: %s", (s) => expect(isAlarming(s)).toBe(false));
});
