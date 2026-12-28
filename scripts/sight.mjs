// Puts the body finder where the browser can fetch it from us: the engine out of its package, and Google's model for the 33 points, fetched once and kept in .sight.
// Only for an app with the camera switched on. With it off this does nothing at all, so a build needs no network for it.
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";

const MODEL = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";
/** Of the file fetched twice on 28 December 2026. Both were 5,777,746 bytes and matched the MD5 that Google gives with it. */
const SHA256 = "59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a";
const from = "node_modules/@mediapipe/tasks-vision/", to = "public/sight/", kept = ".sight/pose_landmarker_lite.task", TRIES = 6;

const right = (bytes) => createHash("sha256").update(bytes).digest("hex") === SHA256;
/** Under another name first, so that nobody is ever served half a file. */
const put = (at, make) => { const half = `${at}.${process.pid}`; make(half); renameSync(half, at); };

/** A line that drops is taken up where it broke off. */
async function fetched() {
  let have = Buffer.alloc(0), why = "";
  for (let n = 0; n < TRIES; n++) {
    try {
      const r = await fetch(MODEL, { headers: have.length ? { range: `bytes=${have.length}-` } : {}, signal: AbortSignal.timeout(90_000) });
      if (!r.ok) throw new Error(`the answer was ${r.status}`);
      if (r.status !== 206) have = Buffer.alloc(0);
      for await (const part of r.body) have = Buffer.concat([have, part]);
      if (right(have)) return have;
      why = `${have.length} bytes came, and they are not the file we know`; have = Buffer.alloc(0);
    } catch (e) { why = e.cause?.message ?? e.message; }
    await new Promise((ok) => setTimeout(ok, 500 * n));
  }
  throw new Error(why);
}

if (process.env.NEXT_PUBLIC_TAAL_CAMERA === "on") {
  mkdirSync(to, { recursive: true }); mkdirSync(".sight", { recursive: true });
  for (const [f, name = f.split("/").at(-1)] of [["vision_bundle.mjs"], ["wasm/vision_wasm_module_internal.js"], ["wasm/vision_wasm_module_internal.wasm"], ["LICENSE", "LICENSE.txt"], ["NOTICE", "NOTICE.txt"]]) put(to + name, (half) => copyFileSync(from + f, half));
  if (!existsSync(kept) || !right(readFileSync(kept))) {
    const bytes = await fetched().catch((e) => { console.error(`The camera is switched on, and its model could not be fetched (${e.message}).\nBuild once with a network, or switch NEXT_PUBLIC_TAAL_CAMERA off.\n${MODEL}`); process.exit(1); });
    put(kept, (half) => writeFileSync(half, bytes));
  }
  put(`${to}pose_landmarker_lite.task`, (half) => copyFileSync(kept, half));
}
