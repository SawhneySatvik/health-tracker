import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { Entry } from "@taal/store";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Held } from "@/device/person";

const night = (day: string, sure = "said") => ({ id: day, kind: "sleep", data: { hours: 6 }, day, happened_at: `${day}T01:30:00Z`, source: "voice", sure, replaces: null, gone: false }) as unknown as Entry;
/** What stands on the home page at this hour, with these logs. */
async function shown(entries: Entry[] = [], hour = 9, on = "on") {
  vi.resetModules(); vi.stubEnv("NEXT_PUBLIC_TAAL_SLEEP", on);
  const { SleepAsk } = await import("./SleepAsk"), now = new Date(2026, 11, 28, hour);
  return renderToStaticMarkup(createElement(SleepAsk, { held: { now, zone: Intl.DateTimeFormat().resolvedOptions().timeZone, entries } as unknown as Held }));
}

describe("the line on the home page", () => {
  beforeEach(() => vi.unstubAllEnvs());
  it("leads to the page while nothing is written down for last night", async () => { const all = await shown([night("2026-12-27"), night("2026-12-28", "guess")]); expect(all).toContain('href="/sleep"'); expect(all).toContain("Did your watch count last night?"); });
  it("isn't there once a night is, in the evening, or with the switch off", async () => { expect(await shown([night("2026-12-28")])).toBe(""); expect(await shown([], 19)).toBe(""); expect(await shown([], 2)).toBe(""); expect(await shown([], 9, "off")).toBe(""); });
});
