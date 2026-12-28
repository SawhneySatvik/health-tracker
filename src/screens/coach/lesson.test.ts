import { describe, expect, it } from "vitest";
import type { Shown } from "@/coach/session";
import { renderToStaticMarkup } from "react-dom/server";
import type { Say } from "../shell/words";
import { bigOf, buttonsFor, byClock, commandOf, wayOut } from "./lesson";

const at = (step: Shown["step"], o: Partial<Shown> = {}) => ({ state: "listening", step, waiting: false, ...o }) as Shown;
const STEPS: Shown["step"][] = ["hello", "demo", "your_turn", "set", "rest", "free"];
describe("the buttons of a lesson", () => {
  it("has one large button at every step, and Stop while they move", () => { for (const s of STEPS) expect(buttonsFor(at(s)).main).toBeTruthy(); expect(buttonsFor(at("set")).main).toBe("stop"); expect(buttonsFor(at("free")).main).toBe("stop"); expect(buttonsFor(at("set", { waiting: true })).main).toBe("carry_on"); });
  it("can always be stopped with one tap, and never ends by accident while they move", () => { for (const s of STEPS) { const { main, few } = buttonsFor(at(s)); expect([main, ...few].some((id) => id === "stop" || id === "end"), s).toBe(true); if (s !== "rest") expect(few).not.toContain("end"); expect(buttonsFor(at(s, { waiting: true })).few).toContain("end"); } });
  it("offers nothing to skip where there is one movement, and no question where nobody can answer", () => { for (const s of STEPS) for (const waiting of [true, false]) { expect(buttonsFor(at(s, { waiting }), { one: true }).few).not.toContain("skip"); expect(buttonsFor(at(s, { waiting }), { talk: false }).few).not.toContain("lost"); } });
  it("shows no such buttons after a danger sign", () => { expect(buttonsFor(at("set", { state: "danger" }))).toEqual({ main: null, few: [] }); });
  it("says I'm ready to a rest", () => { expect(commandOf("ready")).toBe("carry_on"); expect(commandOf("stop")).toBe("stop"); });
});
describe("a lesson that waits", () => {
  const big = (o: Partial<Shown>, language = "en") => { const x = bigOf(at("set", { card: { group: "strength" } as unknown as Shown["card"], waiting: true, rep: 7, reps: 8, hold: null, mistake: null, rest: 0, ...o }), ((k: string) => k) as unknown as Say, language); return x && renderToStaticMarkup(x).replace(/<[^>]+>/g, ""); };
  it("still says where they were, in a set, a hold and a rest", () => { expect(big({})).toBe("Paused at 7 of 8"); expect(big({ hold: { left: 12, of: 30 } })).toBe("Paused, 12 seconds left"); expect(big({ step: "rest", rest: 40 })).toBe("Paused, 40 seconds left"); expect(big({}, "ta")).toContain("7"); });
  it("has the way out beside the way on, wherever there is one", () => { for (const s of STEPS) { const shown = at(s, { waiting: true }); expect(wayOut(shown, buttonsFor(shown).few), s).toBe(true); } expect(wayOut(at("set"), buttonsFor(at("set")).few)).toBe(false); expect(wayOut(at("rest"), buttonsFor(at("rest")).few)).toBe(false); });
});
describe("whose count it is", () => {
  const eyes = (o: object) => ({ ready: true, blind: null, reps: 0, cue: null, ...o }) as unknown as Shown["eyes"];
  it("is said while the camera is on and hasn't found them, and only in a running set", () => {
    expect(byClock(at("set", { eyes: eyes({ ready: false }) }))).toBe(true); expect(byClock(at("set", { eyes: eyes({ blind: "no_one" }) }))).toBe(true);
    expect(byClock(at("set", { eyes: eyes({}) }))).toBe(false); expect(byClock(at("set", { eyes: null }))).toBe(false); expect(byClock(at("demo", { eyes: eyes({ ready: false }) }))).toBe(false); expect(byClock(at("set", { waiting: true, eyes: eyes({ ready: false }) }))).toBe(false);
  });
});
