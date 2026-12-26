import { createRouter, standIn, type Script } from "@taal/sarvam-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MOST_PAPER, PaperBack, PaperTicket } from "@/paper-turn.ts";
import { jobOf, ticketFor } from "@/server/paper/ticket.ts";
import { replaceRouter } from "@/server/router.ts";
import { POST as look } from "./read/route.ts";
import { POST as start } from "./route.ts";

const jpeg = (size = 400) => { const b = new Uint8Array(size); b.set([0xff, 0xd8, 0xff]); return b; }, HOME = { "x-forwarded-for": "203.0.113.7" }, ELSEWHERE = { "x-forwarded-for": "198.51.100.9" };
const send = (photo: Uint8Array<ArrayBuffer> | string | null, headers: Record<string, string> = HOME) => { const f = new FormData(); if (photo !== null) f.set("photo", typeof photo === "string" ? photo : new Blob([photo], { type: "image/jpeg" })); return start(new Request("http://taal.test/api/paper", { method: "POST", body: f, headers })); };
const ask = (paper: unknown, headers: Record<string, string> = HOME) => look(new Request("http://taal.test/api/paper/read", { method: "POST", body: typeof paper === "string" ? JSON.stringify({ paper }) : JSON.stringify(paper), headers }));
const sarvam = (script?: Script) => { const s = standIn(script); replaceRouter(createRouter({ apiKey: "test", fetch: s, sleep: async () => {} })); return s; };
afterEach(() => { replaceRouter(); vi.useRealTimers(); });

describe("a photo of a paper", () => {
  it("is sent once, asked about with a ticket, and comes back as drafts with no place for a dose", async () => {
    const s = sarvam(), r = await send(jpeg()), { paper } = PaperTicket.parse(await r.json()); expect(r.headers.get("cache-control")).toBe("no-store");
    for (let n = 0; n < 2; n++) expect(PaperBack.parse(await (await ask(paper)).json())).toEqual({ is: "reading" });
    const last = await ask(paper), text = await last.text(), back = PaperBack.parse(JSON.parse(text)); expect(last.headers.get("cache-control")).toBe("no-store");
    expect(back).toMatchObject({ is: "read", sample: true, medicines: [{ name: "Telma", row: "blood_pressure" }, { name: "Zentorva", row: null }] }); expect(text).not.toMatch(/the-photo|"strength"|"times"|"dose"/);
    expect(s.sent.filter((x) => x.path.endsWith("/parse"))).toHaveLength(1);
  });
  it("asks nobody about anything that isn't a JPEG of a fair size from our own page", async () => {
    const s = sarvam(); expect((await send(jpeg(), { origin: "https://elsewhere.example" })).status).toBe(403); expect((await send(jpeg(MOST_PAPER + 1))).status).toBe(413);
    for (const bad of [await send(null), await send("Tab Telma"), await send(new Uint8Array(400)), await send(jpeg(20))]) expect(bad.status).toBe(400); expect(s.sent).toEqual([]);
  });
  it("says why when talk rests, and when Sarvam is down", async () => {
    sarvam({ paper: "out_of_credits" }); const r = await send(jpeg()); expect(r.status).toBe(503); expect(await r.json()).toMatchObject({ resting: "all" });
    sarvam({ paper: "down" }); expect((await send(jpeg())).status).toBe(503); sarvam({ paper: "wrong" }); expect(await (await ask(ticketFor("j", new Request("http://taal.test", { headers: HOME })))).json()).toEqual({ is: "unread" });
  });
});

describe("the ticket", () => {
  const from = (headers: Record<string, string>) => new Request("http://taal.test/", { headers }), at = new Date("2026-12-27T23:58:00+05:30"), later = (minutes: number) => new Date(+at + minutes * 60_000);
  it("opens for the visitor who sent the photo, also past midnight, and for nobody else", async () => {
    const t = ticketFor("job-1", from(HOME), at); expect(jobOf(t, from(HOME), later(1))).toBe("job-1"); expect(jobOf(t, from(HOME), later(10))).toBe("job-1");
    expect(jobOf(t, from(ELSEWHERE), later(1))).toBeNull(); expect(jobOf(t, from(HOME), later(31))).toBeNull(); expect(jobOf(t, from(HOME), later(-1))).toBeNull();
  });
  it("is worth nothing when it was made up or changed", () => {
    const t = ticketFor("job-1", from(HOME), at), [body, mark] = t.split("."), other = Buffer.from(JSON.stringify(["job-2", +at])).toString("base64url");
    for (const bad of [`${other}.${mark}`, `${body}.${mark.slice(0, -2)}AA`, `${body}.`, body, `.${mark}`, `${t}.x`, "job-1", "", "e30.e30"]) expect(jobOf(bad, from(HOME), later(1))).toBeNull();
  });
  it("is looked at before Sarvam is asked anything", async () => {
    const s = sarvam(), { paper } = PaperTicket.parse(await (await send(jpeg())).json()); s.sent.length = 0;
    expect((await ask(paper, ELSEWHERE)).status).toBe(403); expect((await ask("sample-1-and-something-made-up")).status).toBe(403); expect((await ask({ job: "sample-1" })).status).toBe(400); expect((await ask({ paper: "x".repeat(2000) })).status).toBe(413); expect((await ask(paper, { ...HOME, origin: "https://elsewhere.example" })).status).toBe(403);
    expect(s.sent).toEqual([]);
  });
});
