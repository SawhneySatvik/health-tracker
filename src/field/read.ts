// Turns words on the page into the places of their pixels, in the very font the page uses.

/** Four numbers for each pixel: across, down, and two random ones that make each move its own way. */
export type Pixels = Float32Array<ArrayBuffer>;

interface Kept { key: string; pixels: Pixels }
const kept = new WeakMap<HTMLElement, Kept>();

const canSpace = () => typeof CanvasRenderingContext2D !== "undefined" && "letterSpacing" in CanvasRenderingContext2D.prototype;

/** The pieces to draw one at a time. Without letter spacing on canvas, each letter is placed by hand. */
function* pieces(text: string, spaced: boolean): Generator<[number, string]> {
  for (const m of text.matchAll(/\S+/g)) {
    if (spaced || !/^[\u0000-\u024f\u2000-\u206f]+$/.test(m[0])) yield [m.index, m[0]];
    else for (let i = 0; i < m[0].length; i++) yield [m.index + i, m[0][i]];
  }
}

/** `grid` is the distance between pixels. Reads only the part of the page the element covers. */
export function read(el: HTMLElement, grid: number): Pixels {
  const box = el.getBoundingClientRect(), style = getComputedStyle(el);
  const key = [el.textContent, style.font, Math.round(box.left), Math.round(box.top), Math.round(box.width), Math.round(box.height), grid].join("|");
  const had = kept.get(el);
  if (had?.key === key) return had.pixels;

  const pad = 12, left = Math.floor(box.left) - pad, top = Math.floor(box.top) - pad;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(box.width) + pad * 2);
  canvas.height = Math.max(1, Math.ceil(box.height) + pad * 2);
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  if (!pen) return new Float32Array();
  pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const spaced = canSpace();
  if (spaced) pen.letterSpacing = style.letterSpacing;
  const rise = pen.measureText("M").fontBoundingBoxAscent;

  const texts = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), range = document.createRange();
  for (let node = texts.nextNode(); node; node = texts.nextNode()) {
    for (const [at, piece] of pieces(node.nodeValue ?? "", spaced || style.letterSpacing === "normal")) {
      range.setStart(node, at);
      range.setEnd(node, at + piece.length);
      const spot = range.getBoundingClientRect();
      pen.fillText(piece, spot.left - left, spot.top - top + rise);
    }
  }

  const { data, width, height } = pen.getImageData(0, 0, canvas.width, canvas.height), out: number[] = [];
  let seed = 7;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // starting from the page's own grid keeps the pixels still when an element is read again
  const firstX = Math.ceil(left / grid) * grid - left + grid / 2, firstY = Math.ceil(top / grid) * grid - top + grid / 2;
  for (let y = firstY; y < height; y += grid) for (let x = firstX; x < width; x += grid) {
    if (data[((y | 0) * width + (x | 0)) * 4 + 3] > 120) out.push(x + left, y + top, next(), next());
  }
  const pixels = new Float32Array(out);
  kept.set(el, { key, pixels });
  return pixels;
}
