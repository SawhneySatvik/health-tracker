import type { Cell } from "../parts";

// Small drawings in squares, for a page that is still locked and a page that isn't there.
const smooth = (u: number) => { const k = Math.min(1, Math.max(0, u)); return k * k * (3 - 2 * k); };
/** Always the same "random" number for the same square. */
const speck = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };

const BODY = 9, LOCK = { left: 3, right: 15, top: BODY, bottom: 19 }, ROUND = 9;
export const LOCK_SIZE = { columns: 19, rows: 20 };
/** A padlock that fills up square by square. When it is full the shackle lifts, and it begins again. */
export const lock: Cell = (x, y, t) => {
  const c = t % ROUND, full = smooth(c / 6.2), up = Math.round(3 * smooth((c - 6.4) / 0.5) * (1 - smooth((c - 8.4) / 0.5)));
  if (y >= LOCK.top && y <= LOCK.bottom && x >= LOCK.left && x <= LOCK.right) {
    const hole = (Math.hypot(x - 9, y - 13) < 1.6) || (x === 9 && y > 13 && y < 17), placed = (LOCK.bottom - y + speck(x, y) * 3.4) / 14 < full;
    if (hole) return [0.1, false];
    return placed ? [0.72 + 0.28 * Math.sin(t * 2.1 + speck(x, y) * 6.3), true] : [0.16, false];
  }
  const sy = y + up, across = x === 5 || x === 6 || x === 12 || x === 13, arch = Math.hypot(x - 9, (sy - 5) * 1.05);
  const shackle = (sy >= 5 && y < LOCK.top && across) || (sy < 5 && arch >= 2.9 && arch < 4.7);
  return shackle ? [0.85, false] : [speck(x + Math.floor(t * 1.5), y) > 0.985 ? 0.3 : 0, true];
};

const FOUR = ["1..1.", "1..1.", "1..1.", "11111", "...1.", "...1.", "...1."], NOUGHT = [".111.", "1...1", "1...1", "1...1", "1...1", "1...1", ".111."];
const SIGN = FOUR.map((_, y) => `${FOUR[y]}.${NOUGHT[y]}.${FOUR[y]}`);
export const LOST_SIZE = { columns: 17, rows: 11 };
const GROUND = 10;
/** 404. Every few seconds the middle one comes loose, falls to the ground, and climbs back. */
export const lost: Cell = (x, y, t) => {
  const c = t % 7, middle = x > 5 && x < 11, late = speck(x, 3) * 0.7, away = middle ? smooth((c - 2.4 - late) / 0.55) * (1 - smooth((c - 5 - late) / 0.9)) : 0;
  const from = y - 1 - Math.round(away * 3), on = SIGN[from]?.[x] === "1";
  if (on) return [middle ? 1 : 0.78 + 0.16 * Math.sin(t * 1.7 + x * 0.6), middle];
  return y === GROUND ? [0.22, false] : [SIGN[y - 1]?.[x] === "1" ? 0.1 : 0, false];
};
