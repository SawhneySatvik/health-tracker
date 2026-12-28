import { describe, expect, it } from "vitest";
import { dayOf, dayStarts, overUntil } from "../src/day.ts";

const over = (at: string, zone = "Asia/Kolkata") => overUntil(new Date(at), zone);
describe("when a day begins, and when the rest after a danger sign ends", () => {
  it("is 4 in the morning to the millisecond, also where the clocks change", () => {
    for (const [day, zone, at] of [["2026-12-27", "Asia/Kolkata", "2026-12-26T22:30:00.000Z"], ["2026-12-27", "Asia/Kathmandu", "2026-12-26T22:15:00.000Z"], ["2027-03-14", "America/New_York", "2027-03-14T08:00:00.000Z"], ["2027-11-07", "America/New_York", "2027-11-07T09:00:00.000Z"], ["2026-12-27", "Pacific/Kiritimati", "2026-12-26T14:00:00.000Z"], ["2026-12-27", "Pacific/Pago_Pago", "2026-12-27T15:00:00.000Z"]] as const) {
      const t = dayStarts(day, zone); expect(new Date(t).toISOString(), zone).toBe(at); expect(dayOf(t, zone)).toBe(day); expect(dayOf(t - 1, zone) < day).toBe(true);
    }
  });
  it("ends exactly as the day turns, whenever the sign came", () => { expect(over("2026-12-26T06:17:23.456Z")).toBe("2026-12-26T22:30:00.000Z"); expect(over("2026-12-26T14:29:00Z")).toBe("2026-12-26T22:30:00.000Z"); });
  it("and never sooner than 8 hours after it", () => { expect(over("2026-12-26T22:25:00Z")).toBe("2026-12-27T06:25:00.000Z"); expect(over("2026-12-26T18:30:00Z")).toBe("2026-12-27T02:30:00.000Z"); });
});
