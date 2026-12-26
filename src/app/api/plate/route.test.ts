import { createRouter, standIn } from "@taal/sarvam-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MOST_PHOTO, PlateBack } from "@/plate-turn.ts";
import { replaceRouter } from "@/server/router.ts";
import { POST } from "./route.ts";

const jpeg = (size = 400) => { const b = new Uint8Array(size); b.set([0xff, 0xd8, 0xff]); return b; };
const send = (photo: Uint8Array<ArrayBuffer> | string | null, zone = "Asia/Kolkata", headers: Record<string, string> = {}) => { const f = new FormData(); if (photo !== null) f.set("photo", typeof photo === "string" ? photo : new Blob([photo], { type: "image/jpeg" })); f.set("zone", zone); return POST(new Request("http://taal.test/api/plate", { method: "POST", body: f, headers })); };
afterEach(() => { replaceRouter(); vi.restoreAllMocks(); });

describe("a photo of a plate", () => {
  it("comes back as guesses in the shape the page reads", async () => {
    replaceRouter(createRouter({ apiKey: "test", fetch: standIn({ think: { text: JSON.stringify({ dishes: ["roti", "dal", "something odd"] }) } }) }));
    const r = await send(jpeg()), back = PlateBack.parse(await r.json()); expect(r.headers.get("cache-control")).toBe("no-store");
    expect(back).toMatchObject({ others: 1, lines: [{ kind: "meal", sure: "guess" }, { kind: "meal", sure: "guess" }] });
  });
  it("asks nobody about anything that isn't a small JPEG from our own page", async () => {
    const calls = vi.fn(); replaceRouter(createRouter({ apiKey: "test", fetch: calls }));
    expect((await send(jpeg(), "Asia/Kolkata", { origin: "https://elsewhere.example" })).status).toBe(403); expect((await send(jpeg(MOST_PHOTO + 1))).status).toBe(413);
    for (const bad of [await send(null), await send("roti"), await send(new Uint8Array(400)), await send(jpeg(), "Nowhere/Land")]) expect(bad.status).toBe(400);
    expect(calls).not.toHaveBeenCalled();
  });
});
