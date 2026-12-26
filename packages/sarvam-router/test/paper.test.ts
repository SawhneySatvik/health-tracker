import { describe, expect, it } from "vitest";
import { createRouter, standIn } from "../src/index.ts";

const me = { visitor: "v1" }, page = { bytes: new Uint8Array([1]), mime: "image/jpeg" };
const block = (v: unknown) => (v as { documents: { pages: { blocks: { text: string }[] }[] }[] }).documents[0].pages[0].blocks[0].text;

describe("a paper", () => {
  it("is waited for, read once, and paid for once", async () => {
    const s = standIn(), r = createRouter({ apiKey: "t", fetch: s }), { value, trace } = await r.readDocument(page, 1, me); expect(trace).toMatchObject({ credits: 0.5, sample: true });
    const states = []; for (let n = 0; n < 4; n++) states.push((await r.documentStatus(value.jobId, me)).value.status); expect(states).toEqual(["pending", "running", "completed", "completed"]);
    const got = await r.documentResult(value.jobId, me); expect(block(got.value)).toMatch(/SAMPLE\. Made up/); expect(got.trace).toMatchObject({ credits: 0, sample: true }); expect((await r.spent("v1")).mine.credits).toBe(0.5);
    expect(s.sent[0].body).toMatchObject({ output_format: "json", content_type: "mixed" }); expect(s.sent[0].body).not.toHaveProperty("language");
  });
  it("can be another one, one nobody can read, and one that never comes", async () => {
    expect(block((await createRouter({ apiKey: "t", fetch: standIn({ paper: { text: "Bus ticket" } }) }).documentResult("j", me)).value)).toBe("Bus ticket");
    expect((await createRouter({ apiKey: "t", fetch: standIn({ paper: "wrong" }) }).documentStatus("j", me)).value.status).toBe("failed");
    for (const [mood, reason] of [["down", "network"], ["out_of_credits", "resting"], ["garbled", "bad_answer"]] as const) await expect(createRouter({ apiKey: "t", fetch: standIn({ paper: mood }) }).readDocument(page, 1, me)).rejects.toMatchObject({ reason });
  });
});
