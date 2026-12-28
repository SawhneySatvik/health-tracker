import { describe, expect, it, vi } from "vitest";
import { onlyHome } from "./home";

const HOME = "https://taal.example";
function worker() {
  const fetched = vi.fn(async () => new Response("ok")), opened = vi.fn(), beacon = vi.fn(() => true), refused: string[] = [];
  class Asker { open(method: string, url: string | URL) { opened(method, url); } }
  const doors = { fetch: fetched as unknown as typeof fetch, XMLHttpRequest: Asker, navigator: { sendBeacon: beacon }, WebSocket: class {}, EventSource: class {}, WebTransport: class {}, importScripts: vi.fn() };
  onlyHome(doors, HOME, (where) => refused.push(where));
  return { doors, fetched, opened, beacon, refused };
}

describe("nothing leaves the worker that watches", () => {
  it("lets it fetch our own files", async () => {
    const { doors, fetched, refused } = worker();
    await doors.fetch(`${HOME}/sight/pose_landmarker_lite.task`); await doors.fetch("/sight/x.wasm", { method: "GET" }); await doors.fetch(new URL("/places/gym-day.avif", HOME));
    expect(fetched).toHaveBeenCalledTimes(3); expect(refused).toEqual([]);
  });
  it("stops the finder's report of its use, and says where it wanted to go", async () => {
    const { doors, fetched, refused } = worker();
    await expect(doors.fetch("https://odml.pa.googleapis.com/v1/log", { method: "POST", body: "x", keepalive: true })).rejects.toThrow(TypeError);
    await expect(doors.fetch(new Request("https://odml.pa.googleapis.com/v1/log"))).rejects.toThrow(TypeError);
    expect(fetched).not.toHaveBeenCalled(); expect(refused).toEqual(["odml.pa.googleapis.com", "odml.pa.googleapis.com"]);
  });
  it("sends nothing to us either", async () => {
    const { doors, fetched } = worker();
    await expect(doors.fetch(`${HOME}/api/talk`, { method: "POST" })).rejects.toThrow(TypeError);
    await expect(doors.fetch(new Request(`${HOME}/api/talk`, { method: "PUT", body: "x" }))).rejects.toThrow(TypeError);
    await expect(doors.fetch(new Request(`${HOME}/api/talk`), { method: "POST" })).rejects.toThrow(TypeError);
    expect(fetched).not.toHaveBeenCalled();
  });
  it("isn't taken in by an address that looks like ours", async () => {
    const { doors, fetched } = worker();
    for (const url of [`${HOME}.evil.example/x`, "//evil.example/x", "http://taal.example/x", `${HOME}:444/x`, "https://taal.example@evil.example/"]) await expect(doors.fetch(url)).rejects.toThrow(TypeError);
    expect(fetched).not.toHaveBeenCalled();
  });
  it("shuts the older ways out too", () => {
    const { doors, opened, beacon, refused } = worker(), ask = new doors.XMLHttpRequest();
    ask.open("GET", `${HOME}/sight/x`); expect(opened).toHaveBeenCalledTimes(1);
    expect(() => ask.open("GET", "https://elsewhere.example/x")).toThrow(TypeError); expect(() => ask.open("POST", `${HOME}/x`)).toThrow(TypeError);
    expect(doors.navigator.sendBeacon()).toBe(false); expect(beacon).not.toHaveBeenCalled();
    expect(doors.WebSocket).toBeUndefined(); expect(doors.EventSource).toBeUndefined(); expect(doors.WebTransport).toBeUndefined(); expect(() => doors.importScripts()).toThrow(TypeError);
    expect(opened).toHaveBeenCalledTimes(1); expect(refused).toContain("elsewhere.example");
  });
  it("can't be opened again by what is loaded after it", () => {
    const { doors } = worker();
    expect(() => { doors.fetch = (async () => new Response()) as typeof fetch; }).toThrow(TypeError);
    expect(() => Object.defineProperty(doors, "fetch", { value: null })).toThrow(TypeError);
  });
});
