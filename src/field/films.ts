// The stills and films behind the field. A still comes first, then its film takes over on the same frame.
import { liveShot, type Live } from "./live";
import { film, still, type Drawn, type Light, type PlaceId } from "./places";

export interface Shot {
  key: string; place: PlaceId; light: Light;
  /** What to draw now: the still, or the film once it runs, or the live canvas. */
  source: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement | null;
  /** True when there is a new frame to send to the graphics card. */
  fresh: boolean;
}
interface Reel extends Shot { place: Drawn; waiting: Promise<boolean> | null; video: HTMLVideoElement | null; url: string | null; asked: boolean }

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

export function films(host: HTMLElement, options: { moving: () => boolean; /** Told each time a still turns out to be missing, or is there after all. */ told?: () => void }) {
  const reels = new Map<string, Reel>(), live = liveShot(), lost = new Set<Reel>();
  let playing: string[] = [], rate = 1, paused = false, closed = false;

  function reel(place: Drawn, light: Light): Reel {
    const key = `${place}-${light}`;
    let r = reels.get(key);
    if (!r) reels.set(key, (r = { key, place, light, source: null, fresh: false, waiting: null, video: null, url: null, asked: false }));
    return r;
  }

  /** Resolves true once the still can be drawn. A failure is tried once more, then given up until asked again. */
  function load(place: PlaceId, light: Light): Promise<boolean> {
    if (place === "live" || place === "was") return Promise.resolve(live.has());
    const r = reel(place, light);
    return (r.waiting ??= (async () => {
      for (let go = 0; go < 2 && !closed; go++) {
        const img = new Image();
        img.src = still(place, light);
        try { await img.decode(); if (!r.source) { r.source = img; r.fresh = true; } if (lost.delete(r)) options.told?.(); return true; }
        catch { await wait(600); }
      }
      r.waiting = null;
      if (r.source === null && !closed) { lost.add(r); options.told?.(); }
      return r.source !== null;
    })());
  }

  function watch(r: Reel, video: HTMLVideoElement) {
    const first = () => { r.source = video; r.fresh = true; };
    if ("requestVideoFrameCallback" in video) {
      const next = () => { if (closed) return; first(); video.requestVideoFrameCallback(next); };
      video.requestVideoFrameCallback(next);
    } else (video as HTMLVideoElement).addEventListener("timeupdate", first);
  }

  async function open(r: Reel) {
    const src = film(r.place, r.light);
    if (!src || r.asked || !options.moving()) return;
    r.asked = true;
    try {
      const got = await fetch(src);
      if (!got.ok) throw new Error(`${got.status}`);
      const url = URL.createObjectURL(await got.blob());
      if (closed) return URL.revokeObjectURL(url);
      const video = document.createElement("video");
      // Safari wants these as attributes, and wants the film in the page, or it will not play by itself.
      for (const name of ["muted", "loop", "playsinline", "webkit-playsinline", "disablepictureinpicture"]) video.setAttribute(name, "");
      video.muted = video.loop = video.playsInline = true;
      video.preload = "auto";
      video.tabIndex = -1;
      video.style.cssText = "position:absolute;width:2px;height:2px;opacity:0;pointer-events:none";
      video.src = r.url = url;
      r.video = video;
      host.append(video);
      watch(r, video);
      settle();
    } catch { r.asked = false; }
  }

  /** Plays the films that are on screen and rests the others. */
  function settle() {
    for (const r of reels.values()) {
      if (!r.video) continue;
      r.video.playbackRate = rate;
      // A phone saving power may refuse. The still stays, and the next touch tries again.
      if (!paused && playing.includes(r.key) && options.moving()) { if (r.video.paused) r.video.play().catch(() => {}); } else r.video.pause();
    }
  }
  addEventListener("pointerdown", settle, { passive: true });

  return {
    shot: (place: PlaceId, light: Light): Shot => (place === "live" ? live.shot : place === "was" ? live.was : reel(place, light)),
    live: (source: Live | null) => live.set(source),
    look: live.look,
    focus: live.focus,
    keep: live.keep,
    stood: live.stood,
    load,
    /** The places whose still could not be fetched in this light. */
    lost: (light: Light) => new Set([...lost].filter((r) => r.light === light).map((r) => r.place as PlaceId)),
    /** Asks for everything that is missing once more, the films on screen too. */
    async again() { const { length } = playing; playing = []; await Promise.all([...lost].map((r) => load(r.place, r.light))); return length > 0; },
    /** The places on screen. Their stills come at once, their films when the stills are in. */
    async show(places: PlaceId[], light: Light) {
      const wanted = places.map((p) => `${p}-${light}`);
      if (wanted.join() === playing.join()) return;
      playing = wanted;
      settle();
      for (const p of places) {
        await load(p, light);
        if (playing !== wanted || closed) return;
        if (p !== "live" && p !== "was") await open(reel(p, light));
      }
    },
    speed(n: number) { rate = n; settle(); },
    pause(on: boolean) { paused = on; settle(); },
    /** After a lost context, everything has to be sent again. */
    refresh() { for (const r of [...reels.values(), live.shot, live.was]) r.fresh = r.source !== null; },
    close() {
      closed = true;
      removeEventListener("pointerdown", settle);
      for (const r of reels.values()) {
        if (r.video) { r.video.pause(); r.video.removeAttribute("src"); r.video.load(); r.video.remove(); }
        if (r.url) URL.revokeObjectURL(r.url);
      }
      reels.clear();
      live.set(null);
    },
  };
}
export type Films = ReturnType<typeof films>;
