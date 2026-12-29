"use client";
import type { Fact } from "@taal/sight";
import type { Ask, Chip, Count, Tell } from "./talk";

/**
 * `asking`: the browser asks about the camera. `loading`: the camera is on, and the body finder is being fetched. `watching`: it counts.
 * All the others are the end, and the camera is off: `refused` and `no_camera` before it began, `unsupported` where this browser can't do it, `no_signal` when its files couldn't be fetched,
 * `bad_film` when the chosen file can't be played here, which says nothing about the camera, `ended` when a film is over, and `stopped` by a tap, a hidden page or a camera that went away.
 */
export type WatchState = "asking" | "loading" | "watching" | "refused" | "no_camera" | "unsupported" | "no_signal" | "bad_film" | "ended" | "stopped";
export interface Watch extends Count {
  /** The camera, or a film from this device. */
  source: "camera" | Blob;
  /** Where the person can see themselves. Without one, nothing is shown. */
  video?: HTMLVideoElement;
  /** Only when something in it has changed. */
  onFact: (fact: Fact) => void;
  onState: (state: WatchState) => void;
  /** For testing: how fast it goes, and where the finder wanted to send something. */
  onPace?: (pace: Pace) => void;
}
export interface Pace { perSecond: number; ms: number; refused: string[] }
/** Wide or high, no more than this is needed to find a body. */
const WIDE = 640;
/** No sound is asked for. `resizeMode`: as the camera gives it. Without it a browser cuts the picture of a standing phone down to the shape we would like, and with that the head and the feet. */
const CAMERA: MediaStreamConstraints = { audio: false, video: { facingMode: "user", width: { ideal: WIDE }, height: { ideal: 480 }, frameRate: { ideal: 30 }, resizeMode: "none" } as MediaTrackConstraints };

/**
 * Watches one person move, on this device only. Call it from a tap, because the browser asks about the camera then.
 * No picture is kept, recorded or sent. `stop` turns the camera off at once and may be called at any time, also twice.
 * `plan` says which movement. Without one it is the squat, and `depthAllowed` is how far this person's plan lets their knees bend, in that card's degrees: leave it out and nobody is ever asked to go lower.
 * `count` goes on with another movement, from nothing, and the camera stays as it is.
 *
 *   const watching = watch({ source: "camera", video, onState, onFact: ({ reps, depth, cue, sees, ready }) => ... });
 *   watching.stop();
 */
export function watch({ source, plan, depthAllowed, video = document.createElement("video"), onFact, onState, onPace }: Watch): { stop(): void; count(what: Count): void } {
  let over = false, stream: MediaStream | null = null, film: string | null = null, worker: Worker | null = null, busy = true, begun = false, fact: Fact | null = null, what: Count = { plan, depthAllowed }, n = 0;
  const till = new AbortController(), { signal } = till, times: { at: number; ms: number }[] = [], refused: string[] = [];

  const end = (state: WatchState) => {
    if (over) return;
    over = true;
    till.abort(); worker?.terminate(); stream?.getTracks().forEach((t) => t.stop());
    video.pause(); video.srcObject = null;
    if (film) { video.removeAttribute("src"); video.load(); URL.revokeObjectURL(film); }
    onState(state);
  };
  const stop = () => end("stopped");
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); }, { signal }); addEventListener("pagehide", stop, { signal });

  const ask = (what: Ask, give: Transferable[] = []) => worker?.postMessage(what, give);
  /** One picture at a time. Those that come while it is busy are let go. */
  const take = async (at: number) => {
    if (over) return;
    next();
    if (busy || video.readyState < 2 || !video.videoWidth) return;
    busy = true;
    const { videoWidth: w, videoHeight: h } = video, k = WIDE / Math.max(w, h);
    try {
      const picture = await createImageBitmap(video, k < 1 ? { resizeWidth: Math.round(w * k), resizeHeight: Math.round(h * k), resizeQuality: "medium" } : undefined);
      if (over) picture.close(); else ask({ do: "look", at, picture }, [picture]);
    } catch { busy = false; }
  };
  // A film has its own clock, so it is counted the same on a slow computer.
  const next = () => { if ("requestVideoFrameCallback" in video) video.requestVideoFrameCallback((now, { mediaTime }) => void take(film ? mediaTime * 1000 : now)); else requestAnimationFrame((now) => void take(film ? (video as HTMLVideoElement).currentTime * 1000 : now)); };

  const start = (chip: Chip) => {
    worker = new Worker(new URL("./finder.worker.ts", import.meta.url), { type: "module" });
    // The graphics chip first. If it can't, the processor, in a new worker: the engine can only be started once in each.
    const failed = (why: "no_signal" | "unsupported") => { if (over) return; worker?.terminate(); if (why === "unsupported" && chip === "GPU" && !begun) start("CPU"); else end(why); };
    worker.onerror = (e) => { console.warn("The body finder stopped", e.message); failed("unsupported"); };
    worker.onmessage = ({ data }: MessageEvent<Tell>) => {
      if (over) return;
      if (data.is === "failed") return failed(data.why);
      if (data.is === "refused") { refused.push(data.where); return; }
      busy = false;
      if (data.is === "ready") { begun = true; onState("watching"); next(); if (film) void video.play().catch(() => end("bad_film")); return; }
      const now = performance.now(); times.push({ at: now, ms: data.ms }); while (now - times[0].at > 2_000) times.shift();
      onPace?.({ perSecond: times.length > 1 ? (times.length - 1) / ((now - times[0].at) / 1000) : 0, ms: times.map((t) => t.ms).sort((a, b) => a - b)[times.length >> 1], refused });
      // It was still about the movement before.
      if (data.n !== n) return;
      const same = fact && (Object.keys({ ...fact, ...data.fact }) as (keyof Fact)[]).every((k) => fact![k] === data.fact[k]);
      if (!same) onFact((fact = data.fact));
    };
    ask({ do: "count", n, ...what }); ask({ do: "open", home: location.origin, chip });
  };

  /** The last picture of a film may still be looked at. */
  const finished = () => { if (busy) setTimeout(finished, 40); else end("ended"); };

  void (async () => {
    // So that whoever called has `stop` in hand before the first word comes back.
    await null;
    if (over) return;
    video.muted = video.playsInline = true;
    if (source === "camera") {
      if (!navigator.mediaDevices?.getUserMedia) return end("no_camera");
      onState("asking");
      const got = await navigator.mediaDevices.getUserMedia(CAMERA).catch((e: DOMException) => { end(/NotAllowed|Security/.test(e.name) ? "refused" : "no_camera"); return null; });
      if (!got) return;
      // They may have stopped it while the browser was still asking.
      if (over) return got.getTracks().forEach((t) => t.stop());
      stream = got; got.getVideoTracks()[0].addEventListener("ended", stop, { signal });
      video.srcObject = got; void video.play().catch(() => {});
    } else {
      film = URL.createObjectURL(source); video.src = film;
      video.addEventListener("ended", finished, { signal }); video.addEventListener("error", () => end("bad_film"), { signal });
      // A sound has no picture, and would be watched to its end as if nobody were in it.
      video.addEventListener("loadedmetadata", () => { if (!video.videoWidth) end("bad_film"); }, { signal });
    }
    onState("loading"); start("GPU");
  })();
  return { stop, count(next) { what = next; fact = null; ask({ do: "count", n: ++n, ...next }); } };
}
