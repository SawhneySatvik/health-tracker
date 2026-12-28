import { createElement, createRef } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { LiveStage } from "@/stage";
import W from "../../../content/words/new/body.json";

vi.mock("@/field", () => ({ useField: () => null, onPicture: () => null }));
const load = async (on: boolean) => { vi.resetModules(); vi.stubEnv("NEXT_PUBLIC_TAAL_BODY", on ? "on" : ""); return import("./index"); }, stage = createRef<LiveStage>();
afterEach(() => vi.unstubAllEnvs());

describe("the hand on the body", () => {
  it("is exactly the old layer while the switch is off, with no bar and no names", async () => {
    const { Hands, Turner } = await load(false);
    expect(renderToStaticMarkup(createElement(Hands, { stage, className: "turn", title: "Drag" }))).toBe('<div class="turn" title="Drag" aria-hidden="true"></div>');
    expect(renderToStaticMarkup(createElement(Hands, { stage, className: "turn" }))).toBe('<div class="turn" aria-hidden="true"></div>');
    expect(renderToStaticMarkup(createElement(Turner, { stage }))).toBe("");
  });
  it("can be reached, named and used by keyboard once it is on", async () => {
    const { Hands, Turner } = await load(true), layer = renderToStaticMarkup(createElement(Hands, { stage, className: "turn" })), bar = renderToStaticMarkup(createElement(Turner, { stage }));
    expect(layer).toContain('role="application"'); expect(layer).toContain('tabindex="0"'); expect(layer).toContain("aria-label="); expect(layer).not.toContain("aria-hidden");
    expect(bar.match(/<button/g)).toHaveLength(4); expect(bar).toContain('type="range"'); expect(bar).toContain(`aria-label="${W["body.through"].en}"`); expect(bar).toContain("aria-pressed");
  });
  it("shows the bar only while a lesson waits with a movement to look at", async () => {
    const { mayLook } = await load(true);
    for (const step of ["hello", "demo", "your_turn", "set", "free"] as const) { expect(mayLook({ step, waiting: true })).toBe(true); expect(mayLook({ step, waiting: false })).toBe(false); }
    for (const step of ["new", "rest", "felt", "done"] as const) expect(mayLook({ step, waiting: true })).toBe(false);
  });
});
