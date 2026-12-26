"use client";
import { PaperBack, PaperTicket, type PaperRead } from "@/paper-turn";

/** The longest side, in dots. At 1,500 by 2,000 Sarvam read every letter of a page that filled only half of the photo. */
const SIDE = 2000;
/** How softly the edges of the letters may run. A clear photo is at 3 to 4.5. At 8 the reader got letters wrong, and at 26 it made up medicines that were on no paper. */
const SOFTEST = 6;
/** Squares of this many dots are looked at one by one. */
const TILE = 32, CONTRAST = 45;

/**
 * How blurred the writing is: for the usual square with writing in it, over how many dots the ink turns into paper. Up and down, and across, whichever is worse, since a hand shakes one way.
 * Null when there is no writing dark enough to tell. `dots` is four numbers for each dot, as a canvas gives them.
 */
export function softness(dots: ArrayLike<number>, wide: number, tall: number): number | null {
  // Two more dots on every side: each smoothing uses one up.
  const edge = TILE + 4, inside = (TILE - 2) ** 2, shade = new Float32Array(inside), dx = new Float32Array(inside), dy = new Float32Array(inside), across: number[] = [], down: number[] = [];
  let grey = new Float32Array(edge * edge), next = new Float32Array(edge * edge); const at = (a: Float32Array, share: number) => a[Math.floor((inside - 1) * share)];
  // Every second square, like a chess board: the answer is the same, and a slow phone waits half as long.
  for (let row = 1; (row + 2) * TILE <= tall; row++) for (let col = 1 + (row % 2); (col + 2) * TILE <= wide; col += 2) {
    let low = 255, high = 0; for (let y = 0, k = 0; y < edge; y++) for (let x = 0, i = ((row * TILE + y - 2) * wide + col * TILE - 2) * 4; x < edge; x++, i += 4, k++) { const g = grey[k] = dots[i] * 0.3 + dots[i + 1] * 0.59 + dots[i + 2] * 0.11; if (g < low) low = g; if (g > high) high = g; }
    if (high - low < CONTRAST) continue;
    // The grain of a dark photo has sharp edges too, so it is smoothed away first.
    for (let n = 1; n <= 2; n++) { for (let y = n; y < edge - n; y++) for (let x = n, i = y * edge + n; x < edge - n; x++, i++) next[i] = (grey[i - edge - 1] + grey[i - edge] + grey[i - edge + 1] + grey[i - 1] + grey[i] + grey[i + 1] + grey[i + edge - 1] + grey[i + edge] + grey[i + edge + 1]) / 9; [grey, next] = [next, grey]; }
    let k = 0; for (let y = 3; y < edge - 3; y++) for (let x = 3, i = y * edge + 3; x < edge - 3; x++, i++, k++) { shade[k] = grey[i]; dx[k] = Math.abs(grey[i + 1] - grey[i - 1]) / 2; dy[k] = Math.abs(grey[i + edge] - grey[i - edge]) / 2; }
    shade.sort(); const contrast = at(shade, 0.98) - at(shade, 0.02); if (contrast < CONTRAST) continue;
    dx.sort(); dy.sort(); across.push(contrast / (at(dx, 0.98) || 0.01)); down.push(contrast / (at(dy, 0.98) || 0.01));
  }
  if (across.length < 4) return null;
  const middle = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1]; return Math.max(middle(across), middle(down));
}

/** A smaller copy, drawn afresh. Where and when it was taken stay behind with the original. Nothing comes back for a photo that would only be guessed at. */
async function ready(file: Blob): Promise<Blob | "blurred" | "unread"> {
  const picture = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const by = Math.min(1, SIDE / Math.max(picture.width, picture.height)), canvas = document.createElement("canvas"), wide = canvas.width = Math.max(1, Math.round(picture.width * by)), tall = canvas.height = Math.max(1, Math.round(picture.height * by));
    const pen = canvas.getContext("2d", { willReadFrequently: true })!; pen.fillStyle = "#fff"; pen.fillRect(0, 0, wide, tall); pen.drawImage(picture, 0, 0, wide, tall);
    const soft = softness(pen.getImageData(0, 0, wide, tall).data, wide, tall); if (soft === null) return "unread"; if (soft > SOFTEST) return "blurred";
    return await new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("no picture"))), "image/jpeg", 0.85));
  } finally { picture.close(); }
}

/** What came of a photo. */
export type Paper = PaperRead | { is: "blurred" | "unread" | "other" | "offline" | "resting" | "lost" };
/** A page usually takes two seconds. After this long nobody should be kept waiting. */
const PATIENCE = 90_000, EVERY = 1_500, LATER = 4_000;
const pause = (ms: number, signal: AbortSignal) => new Promise<void>((ok) => { const t = setTimeout(ok, ms); signal.addEventListener("abort", () => { clearTimeout(t); ok(); }, { once: true }); });
const gone = (): Paper => ({ is: navigator.onLine ? "lost" : "offline" });
const no = async (r: Response): Promise<Paper> => ({ is: ((await r.json().catch(() => ({}))) as { resting?: string }).resting ? "resting" : "lost" });

/** Sends the photo once, then asks until it is read. Nothing is written down here or anywhere else. */
export async function readPaper(file: Blob, signal: AbortSignal = new AbortController().signal): Promise<Paper> {
  if (!navigator.onLine) return { is: "offline" };
  let photo: Awaited<ReturnType<typeof ready>>; try { photo = await ready(file); } catch { return { is: "unread" }; }
  if (typeof photo === "string") return { is: photo };
  const within = (ms: number) => AbortSignal.any([AbortSignal.timeout(ms), signal]), began = Date.now(); let ticket: string;
  try {
    const form = new FormData(); form.set("photo", photo); const r = await fetch("/api/paper", { method: "POST", body: form, signal: within(29_000) });
    if (!r.ok) return await no(r); ticket = PaperTicket.parse(await r.json()).paper;
  } catch { return gone(); }
  // One answer that gets lost on the way is no reason to give up on a paper that has been read by now.
  for (let failed = 0; !signal.aborted && failed < 3 && Date.now() - began < PATIENCE;) {
    await pause(Date.now() - began < 15_000 ? EVERY : LATER, signal); if (signal.aborted) break;
    try {
      const r = await fetch("/api/paper/read", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ paper: ticket }), signal: within(25_000) });
      if (!r.ok) { const why = await no(r); if (why.is === "resting" || r.status < 500) return why; failed++; continue; }
      const back = PaperBack.parse(await r.json()); if (back.is !== "reading") return back; failed = 0;
    } catch { failed++; }
  }
  return gone();
}
