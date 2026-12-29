import { createElement, type FunctionComponent } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const set = (tour: string) => { vi.resetModules(); for (const k of ["FRONT", "STORY", "CAMERA", "WATCH", "BUDDY", "MEALS"]) vi.stubEnv(`NEXT_PUBLIC_TAAL_${k}`, "on"); vi.stubEnv("NEXT_PUBLIC_TAAL_TOUR", tour); };
const drawn = async (page: "story" | "first") => {
  const { StoryPage } = await import("../first/story/StoryPage"), { FirstPage } = await import("../first/FirstPage"), all = { squat: null, lunge: null, breath: null, stand: null };
  return renderToStaticMarkup(page === "story" ? createElement(StoryPage, { cards: all }) : createElement(FirstPage as FunctionComponent));
};
afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

describe("the switch for the walk", () => {
  it("off: /demo isn't there", async () => { set(""); const { default: Page } = await import("@/app/demo/page"); expect(() => Page()).toThrow(/404/); });
  it("on: it is", async () => { set("on"); const { default: Page } = await import("@/app/demo/page"); expect(() => Page()).not.toThrow(); });
  it.each(["story", "first"] as const)("off: the first page (%s) leads to the example, as before, and nowhere else", async (page) => { set(""); const html = await drawn(page); expect(html).toContain('href="/example"'); expect(html).not.toMatch(/\/demo|Try the demo/); });
  it.each(["story", "first"] as const)("on: its button (%s) stands in the example's place", async (page) => { set("on"); const html = await drawn(page); expect(html).toMatch(/class="[^"]*button[^"]*" href="\/demo">Try the demo</); expect(html).not.toContain('href="/example"'); });
}, 30_000);

describe("the example's row about her buddy", () => {
  const row = async (close: string) => {
    set("on"); vi.stubEnv("NEXT_PUBLIC_TAAL_CLOSE", close); const { ExamplePage } = await import("../example/ExamplePage");
    return renderToStaticMarkup(createElement(ExamplePage)).match(/<b>Her buddy<\/b><span>(.*?)<\/span>/)?.[1];
  };
  it("with the closer buddy on it no longer says that he sees nothing of her health", async () => { expect(await row("on")).toBe("Kabir sees that she moved, and only what she ticked."); });
  it("with it off the line is the one it always was", async () => { expect(await row("")).toBe("Kabir sees that she moved, and nothing about her health."); });
});

describe("the walk's own stop about him", () => {
  it.each(["on", ""])("reads well with the closer buddy %j", async (close) => {
    set("on"); vi.stubEnv("NEXT_PUBLIC_TAAL_CLOSE", close);
    const { Beside } = await import("./Beside"), { ashaOf } = await import("./asha"), { cards } = await import("@/server/cards");
    const asha = ashaOf({ name: "Asha", tablet: "Tablet", date: new Date("2026-12-29T06:00:00Z"), zone: "Asia/Kolkata", cards: cards("en"), small: [] as never });
    const html = renderToStaticMarkup(createElement(Beside, { asha })); expect(html).toContain("Moved today"); expect(html.includes('role="switch"')).toBe(close === "on"); expect(html).not.toContain("Slept");
  });
});
