import type { Language } from "@taal/cards";
import { describe, expect, it } from "vitest";
import { local, moment, timeIn, USUAL_MEALS, when } from "./times.ts";
import { tokens } from "./words.ts";

const at = (s: string, l: Language = "en", now = "2026-12-26T21:30:00+05:30", zone = "Asia/Kolkata") => { const t = tokens(s), w = when(timeIn(t, { from: 0, to: t.length }, l), { now: new Date(now), zone, meals: USUAL_MEALS }); return w && `${local(w.at, zone).slice(5, 16)} ${w.how}`; };

describe("when it was", () => {
  it("reads clock times as the last one that has been", () => { expect(at("around 6")).toBe("12-26T18:00 said"); expect(at("at 9 am")).toBe("12-26T09:00 said"); expect(at("at 3 pm")).toBe("12-26T15:00 said"); expect(at("subah 7 baje", "hi")).toBe("12-26T07:00 said"); expect(at("raat 11 baje", "hi")).toBe("12-25T23:00 said"); expect(at("10 pm")).toBe("12-25T22:00 said"); expect(at("7.30 pm")).toBe("12-26T19:30 said"); });
  it("counts back from now", () => { expect(at("two hours ago")).toBe("12-26T19:30 said"); expect(at("do ghante pehle", "hi")).toBe("12-26T19:30 said"); expect(at("ஒரு மணி நேரத்துக்கு முன்னாடி", "ta")).toBe("12-26T20:30 said"); expect(at("గంట క్రితం", "te")).toBe("12-26T20:30 said"); });
  it("puts parts of the day and meals in their place", () => { expect(at("this morning")).toBe("12-26T08:30 part"); expect(at("after lunch")).toBe("12-26T14:00 part"); expect(at("two hours after lunch")).toBe("12-26T15:30 part"); expect(at("last night")).toBe("12-25T21:00 part"); expect(at("kal shaam ko", "hi")).toBe("12-25T17:30 part"); expect(at("yesterday dinner")).toBe("12-25T20:30 part"); });
  it("never lands in the future", () => { expect(at("raat ko", "hi", "2026-12-26T08:00:00+05:30")).toBe("12-25T21:00 part"); expect(at("this evening", "en", "2026-12-26T17:00:00+05:30")).toBe("12-26T17:00 part"); expect(at("for lunch", "en", "2026-12-26T12:45:00+05:30")).toBe("12-26T12:45 part"); });
  it("keeps the small hours with the evening before", () => { expect(at("this morning", "en", "2026-12-27T01:00:00+05:30")).toBe("12-26T08:30 part"); expect(at("yesterday morning", "en", "2026-12-27T01:00:00+05:30")).toBe("12-25T08:30 part"); });
  it("doesn't guess at weekdays or last month", () => { expect(at("last month")).toBeNull(); expect(at("on sunday")).toBeNull(); expect(at("3 days ago")).toBeNull(); });
  it("says so when nobody said", () => { expect(at("two rotis")).toBe("12-26T21:30 now"); expect(at("about 6 rotis")).toBe("12-26T21:30 now"); });
  it("works in other zones, and when the clocks change", () => { expect(local(moment("2026-12-26", 510, "America/New_York"), "America/New_York")).toBe("2026-12-26T08:30:00"); expect(local(moment("2026-03-29", 510, "Europe/London"), "Europe/London")).toBe("2026-03-29T08:30:00"); expect(at("this morning", "en", "2026-12-26T18:00:00Z", "Europe/London")).toBe("12-26T08:30 part"); });
});
