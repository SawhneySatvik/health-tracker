// Reminders the phone keeps itself: a calendar file. It works with Taal closed, with no signal and with no account. It never names a medicine.
import type { Medicine, PlanItem } from "@taal/store";

const text = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, "\\n");
/** Lines may hold 75 bytes. A longer one goes on in the next, after a space. */
function fold(line: string): string {
  const out: string[] = []; let now = "", size = 0;
  for (const c of line) { const n = new TextEncoder().encode(c).length; if (size + n > 73) { out.push(now); now = ""; size = 0; } now += c; size += n; }
  return [...out, now].join("\r\n ");
}
const at = (day: string, clock: string) => `${day.replaceAll("-", "")}T${clock.replace(":", "")}00`;

export interface Reminders { from: string; medicines: readonly Medicine[]; plan: readonly PlanItem[]; minutes: number; link: string; made: Date; words: { medicine: string; workout: string } }
/** Every time of day once, however many medicines share it. Times carry no zone, so they stay at that hour wherever the person is. */
export function calendar(r: Reminders): string | null {
  const times = [...new Set(r.medicines.filter((m) => m.active).flatMap((m) => m.times))].sort(), days = new Map<string, string>();
  for (const i of r.plan) if (i.kind === "move" && i.state === "to_do" && i.day >= r.from && !days.has(i.day)) days.set(i.day, i.slot);
  if (!times.length && !days.size) return null;
  const stamp = r.made.toISOString().replace(/[-:]|\.\d+/g, "");
  const event = (id: string, start: string, words: string, long: number, more: string[] = []) => ["BEGIN:VEVENT", `UID:${id}@taal`, `DTSTAMP:${stamp}`, `SEQUENCE:${Math.floor(+r.made / 60_000)}`, `DTSTART:${start}`, `DURATION:PT${long}M`, ...more, `SUMMARY:${text(words)}`, `URL:${r.link}`, "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:PT0M", `DESCRIPTION:${text(words)}`, "END:VALARM", "END:VEVENT"];
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Taal//Reminders//EN", "CALSCALE:GREGORIAN",
    ...times.flatMap((t, n) => event(`medicine-${n + 1}`, at(r.from, t), r.words.medicine, 5, ["RRULE:FREQ=DAILY"])),
    ...[...days].flatMap(([day, slot], n) => event(`workout-${n + 1}`, at(day, /^\d\d:\d\d$/.test(slot) ? slot : "18:00"), r.words.workout, r.minutes)),
    "END:VCALENDAR"];
  return `${lines.map(fold).join("\r\n")}\r\n`;
}
/** Hands a file to the browser. */
export function giveFile(name: string, type: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type })), a = document.createElement("a");
  a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
