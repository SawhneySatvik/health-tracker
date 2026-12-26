// The server's log holds the task, the model, the time, the cost and an id. Never what someone said, ate, felt or takes, and never their name.
import { createRouter, MemoryBudget, standIn } from "@taal/sarvam-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { replaceRouter } from "@/server/router.ts";
import { POST as home } from "./home/route.ts";
import { POST as log } from "./log/route.ts";
import { POST as setup } from "./setup/route.ts";
import { POST as turn } from "./turn/route.ts";

const SECRETS = ["marigold", "Asha", "Telma", "telmisartan", "burpees", "left knee"], words = "I keep thinking about marigold and I had two rotis", now = "2026-12-26T09:00:00+05:30", zone = "Asia/Kolkata";
const telma = { name: "Telma 40", ingredient: "telmisartan", times: ["09:00"], food: "any", active: true };
const about = { name: "Asha", goal: "Get stronger", gate: "go", careful: ["left knee hurts"], facts: ["Slept 6 hours."], knows: ["Can't stand burpees"], week: [] };
const form = (o: object, sound?: Blob) => { const f = new FormData(); f.set("ask", JSON.stringify(o)); if (sound) f.set("sound", sound); return f; };
const ask = (at: string, body: BodyInit) => new Request(`http://taal.test/api/${at}`, { method: "POST", headers: { host: "taal.test" }, body });
const inRealm = (realm: string) => home(ask("home", form({ words, language: "en", realm, now, zone, only_log: false, aloud: true, said: [{ who: "person", words: "marigold again" }], medicines: [{ ...telma, id: "0b0e8f9e-6c1d-4a52-9d2b-0d5f0c1f7a11", strength: "40 mg" }], lowers_sugar: false, meals: null, usual: {}, about })));
const DOORS: Record<string, () => Promise<Response>> = {
  "home, food": () => inRealm("food"), "home, mind": () => inRealm("mind"), "home, health": () => inRealm("health"),
  log: () => log(ask("log", JSON.stringify({ words, language: "en", now, zone, medicines: [telma] }))),
  setup: () => setup(ask("setup", form({ words, language: "en", asking: "health", now, said: [], lowers_sugar: false }))),
  "a lesson": () => turn(ask("turn", form({ words, language: "en", card: "squat", now: { move: "squat", moment: "bottom", through: 0.5, rep: 2, side: "both", view: "side", speed: 1, holding: true, at: 1 }, reps: 5, tried: [], said: [{ who: "person", words: "marigold again" }], aloud: true, who: { gate: "go", careful: ["left knee"], conditions: [], lowersSugar: false } }))),
};
/** Sarvam as it may be: fine, without its danger check, and failing with our own words repeated in the error. */
const echo = (async (_: unknown, init?: RequestInit) => new Response(JSON.stringify({ error: { message: `Could not read: ${words} ${String(init?.body).slice(0, 4000)}` } }), { status: 500 })) as typeof fetch;
const broken = (async () => { throw new Error(`socket closed while sending ${words}`); }) as typeof fetch;
const DAYS = { "a good day": { mode: "sample", allowFakeSafety: true }, "no danger check": { mode: "sample" }, "a day it answers": { apiKey: "test", fetch: standIn() }, "errors that repeat our words": { apiKey: "test", fetch: echo }, "a broken line": { apiKey: "test", fetch: broken } } as const;
afterEach(() => { replaceRouter(); vi.restoreAllMocks(); });

describe("the server's log", () => {
  for (const [day, how] of Object.entries(DAYS)) it.each(Object.entries(DOORS))(`holds nothing a person said: ${day}, %s`, async (_, send) => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((k) => vi.spyOn(console, k).mockImplementation(() => {}));
    replaceRouter(createRouter({ ...how, budget: new MemoryBudget(), log: (l) => console.log(JSON.stringify({ at: "sarvam", ...l })) }));
    const r = await send(), answer = await r.text(); expect(r.status, answer).toBe(200);
    const lines = JSON.stringify(spies.flatMap((s) => s.mock.calls)); if (day.startsWith("a good")) expect(lines).toContain("sarvam");
    for (const s of SECRETS) expect(lines.toLowerCase()).not.toContain(s.toLowerCase());
  }, 20_000);
});
