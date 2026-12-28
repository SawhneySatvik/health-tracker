// The weekly card, drawn on this device. It knows two numbers and a place, so nothing else can be in it.
export const WIDE = 1080, HIGH = 1350;
/** `days` is how many of the last seven had a movement in them. Which ones they were isn't on the card, so nobody sees a day that was missed. */
export interface CardOf { days: number; label: string; /** Null leaves the line away. */ cheers: string | null; when: string; name: string; /** The resolved list of fonts of the page. */ font: string; /** Scripts that hang letters under letters need taller lines. */ tall: boolean; colours: { /** Six digits. */ page: string; ink: string; soft: string; lit: string } }

/** The same grain every time, so that a card looks the same whenever it is drawn. */
const grain = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const CELL = 15, SIDE = 84, SQUARE = 116, GAP = 16;
/** The seven beats, 3, 2, 2, as in our mark. */
const MARK = [[0, 0], [6, 0], [12, 0], [0, 6], [6, 6], [0, 12], [6, 12]] as const;
/** The size at which a line fits. */
export function sizeFor(measure: (size: number) => number, wide: number, most: number, least = 28): number { let size = most; while (size > least && measure(size) > wide) size -= 2; return size; }
/** Where the picture is whole, and how it breaks up into the page: 1 is all picture, 0 is all page. */
export const whole = (y: number) => 1 - Math.min(1, Math.max(0, (y - HIGH * 0.4) / (HIGH * 0.27)));

export function drawCard(c: CanvasRenderingContext2D, picture: CanvasImageSource & { width: number; height: number }, focus: readonly [number, number, ...number[]], o: CardOf): void {
  const { page, ink, soft, lit } = o.colours, line = o.tall ? 1.34 : 1.16;
  c.fillStyle = page; c.fillRect(0, 0, WIDE, HIGH);
  // the place, as large as it has to be to fill the upper part, with the person in the middle of it
  const high = HIGH * 0.68, scale = Math.max(WIDE / picture.width, high / picture.height), w = WIDE / scale, h = high / scale;
  const left = Math.min(picture.width - w, Math.max(0, focus[0] * picture.width - w / 2)), top = Math.min(picture.height - h, Math.max(0, focus[1] * picture.height - h / 2));
  c.drawImage(picture, left, top, w, h, 0, 0, WIDE, high);
  // it breaks up into the page in squares, as every place in Taal does
  c.fillStyle = page;
  for (let y = Math.floor((HIGH * 0.36) / CELL); y * CELL < high; y++) for (let x = 0; x * CELL < WIDE; x++) if (grain(x, y) > whole(y * CELL)) c.fillRect(x * CELL, y * CELL, CELL, CELL);

  // a breath of the page behind the two small lines on top, whatever the picture is there
  const veil = c.createLinearGradient(0, 0, 0, 210); veil.addColorStop(0, `${page}d9`); veil.addColorStop(0.55, `${page}8c`); veil.addColorStop(1, `${page}00`); c.fillStyle = veil; c.fillRect(0, 0, WIDE, 210);

  const font = (size: number, weight = 500) => { c.font = `${weight} ${size}px ${o.font}`; return size; }, wide = WIDE - SIDE * 2;
  const fit = (words: string, most: number, room = wide, weight = 500) => font(sizeFor((s) => { font(s, weight); return c.measureText(words).width; }, room, most), weight);
  c.textBaseline = "alphabetic"; c.textAlign = "left";
  // our mark and name, and which week it was
  c.shadowColor = page; c.shadowBlur = 22; c.fillStyle = ink;
  for (const [x, y] of MARK) c.fillRect(SIDE + x * 2.4, 72 + y * 2.4, 9.6, 9.6);
  font(40); c.fillText(o.name, SIDE + 58, 72 + 32);
  c.textAlign = "right"; font(34, 400); c.fillText(o.when, WIDE - SIDE, 72 + 31); c.textAlign = "left"; c.shadowBlur = 0;

  // from the bottom up: the squares, the cheers, what the number counts, the number
  let y = HIGH - 84;
  const n = Math.min(7, Math.max(0, o.days));
  for (let i = 0; i < n; i++) { c.fillStyle = lit; c.fillRect(SIDE + i * (SQUARE + GAP), y - SQUARE, SQUARE, SQUARE); }
  y -= SQUARE + 44;
  if (o.cheers) { c.fillStyle = soft; const s = fit(o.cheers, 42, wide, 400); c.fillText(o.cheers, SIDE, y); y -= s * line + 22; }
  c.fillStyle = ink; font(300); const number = String(o.days), across = c.measureText(number).width;
  c.shadowColor = page; c.shadowBlur = 40; c.fillText(number, SIDE - 14, y); c.shadowBlur = 0;
  fit(o.label, 84, wide - across - 24); c.fillText(o.label, SIDE + across + 12, y);
}
