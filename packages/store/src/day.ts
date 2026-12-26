const DAY = 86_400_000;

/** Which day something belongs to, where the person is. The day turns over at 4 am, so a meal at 1 am belongs to the day before. */
export function dayOf(when: Date | number | string, zone: string): string {
  // Swedish writes dates as 2026-12-26.
  const [day, hour] = new Intl.DateTimeFormat("sv-SE", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).format(new Date(when)).split(" ");
  return Number(hour) < 4 ? addDays(day, -1) : day;
}
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

/** What the record's clock said when we last heard from it, and how far ahead of it this phone was. Both in milliseconds. */
export interface Drift { seen: number; ahead: number }
const CLOSE = 2 * 60_000;
/**
 * The real time, as near as this phone can tell. A clock that is a day out would put logs on the wrong day.
 * The clock may have been put right since we last heard from the record, and nothing tells us. But time can't be before that moment,
 * so of the two readings, with and without the correction, the first one that is possible is the true one.
 */
export function realTime(phone: number, drift?: Drift): number {
  if (!drift || Math.abs(drift.ahead) < CLOSE) return phone;
  const both = [phone, phone - drift.ahead], possible = both.filter((t) => t >= drift.seen - CLOSE);
  return possible.length ? Math.min(...possible) : Math.max(...both);
}

/** A new id. Doesn't use `crypto.randomUUID`, which is missing when a phone opens the app from a laptop on the same wifi. */
export function newId(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("").replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-");
}
