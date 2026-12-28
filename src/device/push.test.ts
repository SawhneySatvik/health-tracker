import { describe, expect, it } from "vitest";
import type { PlanItem, Profile } from "@taal/store";
import { PushAsk } from "@/buddy/shapes";
import { canPush, timesOf, type Browser } from "./push";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1", ANDROID = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Mobile Safari/537.36", MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15";
const browser = (more: Partial<Browser>): Browser => ({ agent: ANDROID, touch: 5, alone: false, able: true, permission: "default", ...more });

describe("whether this browser can show notifications", () => {
  it("asks where it can, and knows a yes and a no", () => {
    expect(canPush(browser({}))).toBe("ask"); expect(canPush(browser({ permission: "granted" }))).toBe("yes"); expect(canPush(browser({ permission: "denied" }))).toBe("refused"); expect(canPush(browser({ able: false, permission: undefined }))).toBe("no");
  });
  it("shows the way to the home screen on an iPhone and an iPad, and asks once Taal is there", () => {
    const none = { able: false, permission: undefined };
    expect(canPush(browser({ agent: IPHONE, ...none }))).toBe("install"); expect(canPush(browser({ agent: MAC, touch: 5, ...none }))).toBe("install"); expect(canPush(browser({ agent: IPHONE, alone: true }))).toBe("ask");
    expect(canPush(browser({ agent: MAC, touch: 0 }))).toBe("ask");
  });
  it("doesn't send an old iPhone on a way that leads nowhere", () => {
    expect(canPush(browser({ agent: IPHONE.replace("18_5", "15_7"), able: false }))).toBe("no"); expect(canPush(browser({ agent: IPHONE.replace("18_5", "16_3"), able: false }))).toBe("no"); expect(canPush(browser({ agent: IPHONE.replace("18_5", "16_4"), able: false }))).toBe("install");
  });
});

describe("the hours that go to our server", () => {
  const medicine = (name: string, times: string[], active = true) => ({ id: "m", name, ingredient: name, strength: null, times, food: "any", active }), item = (day: string, kind = "move", state = "to_do") => ({ id: "i", day, slot: "18:00", kind, what: "squat 3x8", why: [], state, entry_id: null }) as PlanItem;
  const p = { medicines: [medicine("SECRET", ["21:00", "08:00"]), medicine("OTHER", ["08:00"]), medicine("OLD", ["03:00"], false)] } as unknown as Profile;
  it("are hours and weekdays, and never a medicine's name", () => {
    const t = timesOf(p, [item("2026-12-28"), item("2026-12-30"), item("2026-12-29", "meal"), item("2026-12-20")], "2026-12-28", "18:30", ["workout", "medicine"]);
    expect(t).toEqual({ do: "times", workout: { at: "18:30", days: [1, 3] }, medicine: ["08:00", "21:00"] }); expect(JSON.stringify(t)).not.toMatch(/SECRET|OTHER|squat/); expect(PushAsk.safeParse(t).success).toBe(true);
  });
  it("are left out for a kind that is off, or with nothing planned", () => {
    expect(timesOf(p, [item("2026-12-28")], "2026-12-28", "18:00", ["nudge"])).toEqual({ do: "times", workout: null, medicine: [] }); expect(timesOf(p, [], "2026-12-28", "18:00", ["workout"]).workout).toBeNull();
  });
});
