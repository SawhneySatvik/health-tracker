import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });
describe("the switch for the buddy", () => {
  it.each(["buddy", "with"])("off: /%s isn't there", async (page) => {
    vi.stubEnv("NEXT_PUBLIC_TAAL_BUDDY", ""); vi.resetModules();
    const { default: Page } = page === "buddy" ? await import("@/app/buddy/page") : await import("@/app/with/page"); expect(() => Page()).toThrow(/404/);
  });
  it("on: they are", async () => { vi.stubEnv("NEXT_PUBLIC_TAAL_BUDDY", "on"); vi.resetModules(); const { default: Page } = await import("@/app/with/page"); expect(() => Page()).not.toThrow(); });
  it("the friend's page is kept out of search engines, and says nowhere where somebody came from", async () => { const { metadata } = await import("@/app/with/page"); expect(metadata.robots).toEqual({ index: false, follow: false }); expect(metadata.referrer).toBe("no-referrer"); });
});
