import { Reps, Squats, type Point } from "@taal/sight";
import { onlyHome } from "./home";
import type { Ask, Chip, Count, Tell } from "./talk";

/** The little we use of @mediapipe/tasks-vision 1.5.0. */
interface Found { landmarks: Point[][]; worldLandmarks: Point[][] }
interface Finder { detectForVideo(picture: ImageBitmap | OffscreenCanvas, at: number): Found; setOptions(o: { numPoses: number }): Promise<void> }
interface Library {
  FilesetResolver: { forVisionTasks(folder: string, modules: boolean): Promise<object> };
  PoseLandmarker: { createFromOptions(files: object, o: { baseOptions: { modelAssetBuffer: Uint8Array; delegate: Chip }; runningMode: "VIDEO"; numPoses: number }): Promise<Finder> };
}

const here = self as unknown as { postMessage(m: Tell): void; onmessage: ((e: MessageEvent<Ask>) => void) | null };
let finder: Finder | null = null, counter: Squats | Reps = new Squats(), last = 0, people = 2, bad = 0;
/** The finder wants whole milliseconds that only go forward. */
const look = (picture: ImageBitmap | OffscreenCanvas, at: number) => finder!.detectForVideo(picture, (last = Math.max(last + 1, Math.round(at))));

/** The first picture with a person in it takes seconds, while the graphics chip is being taught. So it sees one of our own pictures of a body before we say we are ready. */
async function warm(home: string) {
  const body = await fetch(`${home}/places/gym-day.avif`).then((r) => r.blob()).then((b) => createImageBitmap(b)).catch(() => null), empty = new OffscreenCanvas(256, 256); empty.getContext("2d")!.fillRect(0, 0, 256, 256);
  for (let n = 1; n <= 3; n++) look(body ?? empty, n);
  look(empty, 4); body?.close();
}

/** One counter for each movement. What the last one knew of how somebody stood goes with it. */
let which = 0;
const count = ({ plan, depthAllowed, n }: Count & { n: number }) => { which = n; counter = plan ? new Reps(plan) : new Squats({ depthAllowed }); };

async function open({ home, chip }: Extract<Ask, { do: "open" }>) {
  onlyHome(self as never, home, (where) => here.postMessage({ is: "refused", where }));
  // Both ways of working need WebGL here. Better to know before nine megabytes are fetched.
  if (typeof OffscreenCanvas === "undefined" || !new OffscreenCanvas(1, 1).getContext("webgl2")) return here.postMessage({ is: "failed", why: "unsupported" });
  const folder = `${home}/sight`;
  let library: Library, model: Uint8Array;
  try {
    // Fetched as a file of ours and not built in: it loads its own engine by address, and only now is every way out shut.
    [library, model] = await Promise.all([import(/* turbopackIgnore: true */ /* webpackIgnore: true */ `${folder}/vision_bundle.mjs`) as Promise<Library>, fetch(`${folder}/pose_landmarker_lite.task`).then(async (r) => { if (!r.ok) throw new Error(String(r.status)); return new Uint8Array(await r.arrayBuffer()); })]);
  } catch { return here.postMessage({ is: "failed", why: "no_signal" }); }
  finder = await library.PoseLandmarker.createFromOptions(await library.FilesetResolver.forVisionTasks(folder, true), { baseOptions: { modelAssetBuffer: model, delegate: chip }, runningMode: "VIDEO", numPoses: people });
  await warm(home);
  here.postMessage({ is: "ready" });
}

/** Its engine is fetched by itself, so a lost signal and a browser that can't do it look the same from here. Asking for something small of ours tells them apart. */
async function why(e: unknown, home: string): Promise<"unsupported" | "no_signal"> {
  console.warn("The body finder didn't start", e);
  return fetch(`${home}/sight/NOTICE.txt`, { cache: "no-store" }).then((r) => (r.ok ? "unsupported" : "no_signal"), () => "no_signal");
}

here.onmessage = async ({ data }) => {
  if (data.do === "open") return void open(data).catch(async (e: unknown) => here.postMessage({ is: "failed", why: await why(e, data.home) }));
  if (data.do === "count") return count(data);
  const { picture, at } = data, begun = performance.now(), { width, height } = picture;
  let found: Found = { landmarks: [], worldLandmarks: [] };
  try { found = look(picture, at + 10); bad = 0; } catch (e) { console.warn("A picture couldn't be read", e); bad++; }
  picture.close();
  // One can go wrong. When none can be read any more, that is said, and not "there is no one".
  if (bad > 9) return here.postMessage({ is: "failed", why: "unsupported" });
  const n = which, fact = counter.look({ at, width, height, points: found.landmarks[0] ?? [], world: found.worldLandmarks[0], people: found.landmarks.length });
  // Until it counts it looks for a second person, to be able to say "one at a time". Then it stays with the one it has: that is quicker, and the finder steadies the points by itself.
  if (people !== (fact.ready ? 1 : 2)) await finder!.setOptions({ numPoses: (people = fact.ready ? 1 : 2) }).catch(() => {});
  here.postMessage({ is: "seen", n, fact, ms: performance.now() - begun });
};
