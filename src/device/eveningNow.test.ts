import { afterEach, describe, expect, it, vi } from "vitest";
import { standing } from "./eveningNow";

afterEach(() => vi.unstubAllGlobals());
const answers = (body: unknown) => vi.stubGlobal("fetch", async () => (body instanceof Error ? Promise.reject(body) : new Response(typeof body === "string" ? body : JSON.stringify(body))));

describe("is there an evening talk now", () => {
  it.each(["closed", "out", "done", "ready"])("%s, as our server says", async (is) => { answers({ is }); expect(await standing()).toBe(is); });
  it.each([["something we don't know", { is: "open" }], ["nothing", {}], ["null", null], ["not our answer at all", "<html>"], ["no line", new Error("offline")]])("%s means nobody could say", async (_, body) => { answers(body); expect(await standing()).toBe("away"); });
});
