import type { Medicine, PlanItem } from "@taal/store";
import { describe, expect, it } from "vitest";
import { calendar, type Reminders } from "./calendar";

const med = (name: string, times: string[], active = true) => ({ id: name, name, times, active, food: "any", ingredient: "", strength: null }) as Medicine, move = (day: string, state = "to_do") => ({ id: day, day, slot: "18:30", kind: "move", what: "squat 3x10", why: [], state, entry_id: null }) as unknown as PlanItem;
const all = (o: Partial<Reminders> = {}) => calendar({ from: "2026-12-26", medicines: [med("Telma 40", ["08:00"]), med("Glycomet", ["08:00", "20:30"])], plan: [move("2026-12-26"), move("2026-12-26"), move("2026-12-28"), move("2026-12-20"), move("2026-12-29", "done")], minutes: 20, link: "https://taal.test/home", made: new Date("2026-12-26T06:00:00Z"), words: { medicine: "ताल: अब जो लेते हैं, उसका समय है, और यह पंक्ति जान-बूझकर लंबी है", workout: "Taal: your 20 minutes" }, ...o });

describe("reminders in the phone's own calendar", () => {
  it("rings once for each time of day, every day, and never says a medicine's name", () => { const c = all()!; expect(c.match(/RRULE:FREQ=DAILY/g)).toHaveLength(2); expect(c).toContain("DTSTART:20261226T080000\r\n"); expect(c).toContain("DTSTART:20261226T203000\r\n"); expect(c).not.toMatch(/Telma|Glycomet/); });
  it("rings once for each workout that is still to come", () => { const c = all()!; expect(c.match(/UID:workout/g)).toHaveLength(2); expect(c).toContain("DTSTART:20261228T183000"); expect(c).not.toContain("20261220"); expect(c).not.toContain("20261229"); });
  it("keeps every line short enough for old calendars", () => { for (const l of all()!.split("\r\n")) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75); expect(all()!.replace(/\r\n /g, "")).toContain("उसका समय है"); });
  it("is nothing when there is nothing to remember", () => { expect(all({ medicines: [med("Telma", ["08:00"], false)], plan: [] })).toBeNull(); });
});
