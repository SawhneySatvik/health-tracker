import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";

/** The worker of public/sw.js, in a pretend browser. */
function worker(open: string[] = [], quiet?: object) {
  const on: Record<string, (e: object) => void> = {}, shown = vi.fn(async () => {}), opened = vi.fn(async () => {}), focused = vi.fn();
  const windows = open.map((url) => ({ url, focus: async () => focused(url) }));
  const self = { addEventListener: (n: string, f: (e: object) => void) => { on[n] = f; }, skipWaiting() {}, location: { origin: "https://taal.example" }, registration: { showNotification: shown }, clients: { claim: async () => {}, matchAll: async () => windows, openWindow: opened } };
  runInNewContext(readFileSync(new URL("../../../public/sw.js", import.meta.url), "utf8"), { self, URL, caches: quiet ? { open: async () => ({ match: async (k: string) => (k === "/quiet" ? new Response(JSON.stringify(quiet)) : undefined) }) } : {}, fetch, Response, setTimeout, Promise });
  const send = async (name: string, e: object) => { let done: Promise<unknown> = Promise.resolve(); on[name]({ ...e, waitUntil: (p: Promise<unknown>) => { done = p; } }); await done; };
  return { shown, opened, focused, push: (data: unknown) => send("push", { data }), tap: async (url: unknown) => { const close = vi.fn(); await send("notificationclick", { notification: { close, data: { url } } }); expect(close).toHaveBeenCalled(); } };
}

describe("the worker", () => {
  it("shows what came, in its language, in the place of the one before", async () => {
    const w = worker(); await w.push({ json: () => ({ title: "Taal", body: "Ravi: ...", tag: "taal-nudge", url: "/buddy", language: "od" }) });
    expect(w.shown).toHaveBeenCalledWith("Taal", expect.objectContaining({ body: "Ravi: ...", tag: "taal-nudge", renotify: true, lang: "or", data: { url: "/buddy" } }));
  });
  it("shows only our name, without a sound, for one that waited while a danger sign came, and a medicine all the same", async () => {
    const soon = new Date(Date.now() + 3_600_000).toISOString(), past = new Date(Date.now() - 1000).toISOString(), go = { title: "Taal", body: "Ravi: Shall we move a little?", tag: "taal-nudge.moves", url: "/with", language: "en" }, proud = { ...go, body: "Ravi: Proud of you", tag: "taal-nudge", url: "/buddy" };
    const show = async (quiet: object, n: object) => { const w = worker([], quiet); await w.push({ json: () => n }); return w.shown.mock.calls[0] as unknown as [string, { body: string; tag: string; silent?: boolean; renotify?: boolean; data: { url: string } }]; };
    const [title, look] = await show({ until: soon, moving: null }, go); expect(title).toBe("Taal"); expect(look).toMatchObject({ body: "", tag: "taal", silent: true, data: { url: "/with" } }); expect(look.renotify).toBeUndefined();
    expect((await show({ until: soon, moving: null }, proud))[1]).toMatchObject({ body: "", data: { url: "/home" } });
    // the first day is over, but they were told to be still: only what is about moving stays away
    expect((await show({ until: past, moving: soon }, go))[1].body).toBe(""); expect((await show({ until: past, moving: soon }, proud))[1].body).toBe(proud.body);
    expect((await show({ until: past, moving: null }, go))[1]).toMatchObject({ body: go.body, tag: "taal-nudge" }); expect((await show({ until: soon, moving: soon }, { ...go, body: "08:00", tag: "taal-medicine" }))[1].body).toBe("08:00");
  });
  it("shows our name when it can't be read", async () => { for (const data of [null, { json: () => { throw new Error("x"); } }, { json: () => null }]) { const w = worker(); await w.push(data); expect(w.shown).toHaveBeenCalledWith("Taal", expect.objectContaining({ body: "", data: { url: "/home" } })); } });
  it("a tap goes to its page, or to the one that is open already, and never to another site", async () => {
    const w = worker(["https://taal.example/move/now", "https://taal.example/buddy?x=1"]); await w.tap("/buddy"); expect(w.focused).toHaveBeenCalledWith("https://taal.example/buddy?x=1"); expect(w.opened).not.toHaveBeenCalled(); await w.tap("/home"); expect(w.opened).toHaveBeenCalledWith("https://taal.example/home");
    for (const bad of ["https://evil.example/", "//evil.example/x", "javascript:alert(1)", undefined, "http://[bad"]) { const x = worker(); await x.tap(bad); expect(x.opened, String(bad)).toHaveBeenCalledWith("https://taal.example/home"); }
  });
  it("doesn't throw the quiet away with the old boxes when a new worker comes", async () => {
    const on: Record<string, (e: object) => void> = {}, gone: string[] = [], self = { addEventListener: (n: string, f: (e: object) => void) => { on[n] = f; }, location: { origin: "https://taal.example" }, clients: { claim: async () => {} } };
    runInNewContext(readFileSync(new URL("../../../public/sw.js", import.meta.url), "utf8"), { self, URL, caches: { keys: async () => ["taal-files-0", "taal-files-1", "taal-quiet-1"], delete: async (n: string) => gone.push(n) }, fetch, Response, setTimeout, Promise });
    let done: Promise<unknown> = Promise.resolve(); on.activate({ waitUntil: (p: Promise<unknown>) => { done = p; } }); await done; expect(gone).toEqual(["taal-files-0"]);
  });
  it("keeps a page that somebody opened, also when the browser has read it before the box is open", async () => {
    const on: Record<string, (e: object) => void> = {}, kept = new Map<string, string>(), box = { match: async () => undefined, keys: async () => [], put: async (k: string, r: Response) => void kept.set(k, await r.text()) };
    const self = { addEventListener: (n: string, f: (e: object) => void) => { on[n] = f; }, skipWaiting() {}, location: { origin: "https://taal.example" } };
    // the browser reads the answer as soon as it has it, and a box takes a moment to open
    const caches = { open: async () => { await new Promise((r) => setTimeout(r, 20)); return box; }, keys: async () => [] };
    const fetch = async () => Object.defineProperty(new Response("the evening"), "type", { value: "basic" });
    runInNewContext(readFileSync(new URL("../../../public/sw.js", import.meta.url), "utf8"), { self, URL, caches, fetch, Response, setTimeout, Promise });
    const waits: Promise<unknown>[] = []; let answer: Promise<Response> | null = null;
    on.fetch({ request: { url: "https://taal.example/evening", method: "GET", mode: "navigate", headers: new Headers() }, waitUntil: (p: Promise<unknown>) => waits.push(p), respondWith: (p: Promise<Response>) => { answer = p; } });
    expect(await (await answer!).text()).toBe("the evening"); await Promise.all(waits);
    expect([...kept.values()]).toEqual(["the evening"]);
  });
  it("leaves the camera's helper to the browser, and still answers for the scripts beside it", () => {
    const on: Record<string, (e: object) => void> = {}, self = { addEventListener: (n: string, f: (e: object) => void) => { on[n] = f; }, skipWaiting() {}, location: { origin: "https://taal.example" } };
    runInNewContext(readFileSync(new URL("../../../public/sw.js", import.meta.url), "utf8"), { self, URL, caches: { open: async () => ({ match: async () => new Response("kept"), keys: async () => [] }) }, fetch, Response, setTimeout, Promise });
    const answered = (destination: string) => { const respondWith = vi.fn(); on.fetch({ request: { url: "https://taal.example/_next/static/chunks/a.js", method: "GET", mode: "cors", destination, headers: new Headers() }, waitUntil: () => {}, respondWith }); return respondWith.mock.calls.length; };
    expect(answered("worker")).toBe(0); expect(answered("script")).toBe(1);
  });
});
