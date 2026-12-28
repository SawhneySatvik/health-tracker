import type { Fact } from "@taal/sight";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Tell } from "./talk";
import { watchSquat, type WatchState } from "./watch";

/** A film as the browser gives it: the test says when it is read, and when it can't be. */
class Film extends EventTarget {
  muted = false; playsInline = false; src = ""; srcObject = null; readyState = 4; videoWidth = 640; videoHeight = 480; currentTime = 0; plays: () => Promise<void> = async () => {};
  play() { return this.plays(); }
  pause() {} load() {} removeAttribute() { this.src = ""; } requestVideoFrameCallback() {}
}
let worker: { onmessage?: (e: { data: Tell }) => void; postMessage(): void; terminate(): void };
beforeEach(() => {
  vi.stubGlobal("document", new EventTarget()); vi.stubGlobal("addEventListener", () => {}); vi.stubGlobal("location", { origin: "http://home" });
  vi.stubGlobal("Worker", class { constructor() { worker = this as never; } postMessage() {} terminate() {} });
});
afterEach(() => vi.unstubAllGlobals());
async function watching(video = new Film()) {
  const states: WatchState[] = [], facts: Fact[] = []; watchSquat({ source: new Blob(["x"]), video: video as never, onFact: (f) => facts.push(f), onState: (s) => states.push(s) });
  await vi.waitFor(() => expect(states).toEqual(["loading"]));
  return { video, states, facts, tell: (data: Tell) => worker.onmessage!({ data }) };
}

describe("a file that isn't a video", () => {
  it("is said about the file, and never about this browser or its camera", async () => {
    const { video, states } = await watching(); video.dispatchEvent(new Event("error")); expect(states).toEqual(["loading", "bad_film"]);
  });
  it("also when it only fails once it should play", async () => {
    const film = new Film(); film.plays = () => Promise.reject(new DOMException("", "NotSupportedError")); const { states, tell } = await watching(film);
    tell({ is: "ready" }); await vi.waitFor(() => expect(states).toEqual(["loading", "watching", "bad_film"]));
  });
  it("and so is one with only sound in it", async () => {
    const { video, states } = await watching(); video.dispatchEvent(new Event("loadedmetadata")); expect(states).toEqual(["loading"]);
    video.videoWidth = 0; video.dispatchEvent(new Event("loadedmetadata")); expect(states).toEqual(["loading", "bad_film"]);
  });
});
it("a browser that can't find bodies still says so", async () => {
  const { states, tell } = await watching(); tell({ is: "failed", why: "unsupported" }); expect(states).toEqual(["loading"]); tell({ is: "failed", why: "unsupported" }); expect(states).toEqual(["loading", "unsupported"]);
});
