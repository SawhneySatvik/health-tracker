import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// What each side hands to the three minutes. The page itself needs a browser.
interface Given { lowersSugar: boolean; bar?: string; resting?: boolean; onDanger: (s: string) => void }
let given: Given | null = null, medicines: object[] = [], ready: string | null = "2026-12-01T06:00:00Z", quiet = false, hush = false; const markIfHere = vi.fn(async () => {}), quietHere = vi.fn();
const pair = { state: "on", other: "Ravi", them: null, can: [], left: 3 };
vi.mock("./Session", () => ({ Session: (p: Given) => { given = p; return null; } })); vi.mock("./None", () => ({ None: () => null })); vi.mock("../buddy/Nudges", () => ({ Nudges: () => null }));
vi.mock("../shell/words", () => ({ useWords: () => ({ say: (k: string) => k, language: "en" }) })); vi.mock("../shell/more", () => ({ useMore: () => ({ say: (k: string) => k }) })); vi.mock("../week/words", () => ({ reasons: (r: string[]) => r }));
vi.mock("@/device/buddy", () => ({ useBuddy: () => ({ standing: { in: true, pair }, why: null }), nudgeBuddy: vi.fn(), hushed: () => hush })); vi.mock("@/device/example", () => ({ useExample: () => false })); vi.mock("@/device/danger", () => ({ markDanger: vi.fn(), markIfHere }));
vi.mock("@/device/hold", () => ({ useQuiet: () => quiet, quietHere })); vi.mock("../buddy/useWith", () => ({ useWith: () => ({ link: { at: "on", on: pair && { ...pair, them: { name: "Meena" } } }, token: () => "t", nudge: vi.fn() }) }));
const profile = () => ({ marks: [], concerns: [], medicines, setup: { goal: "move", screen: [false, false, false, false, false, false, false], doctor_agreed: null }, ready_at: ready, birth_year: 1980 });
vi.mock("@/device/taal", () => ({ openTaal: vi.fn(), useCards: () => [], useMinute: () => new Date("2026-12-28T06:00:00Z"), useTaal: () => ({ ready: true, profile: profile() }), heldBy: () => ({ profile: profile(), entries: [], now: new Date("2026-12-28T06:00:00Z"), zone: "Asia/Kolkata", cards: [] }) }));
const { OwnSide } = await import("./OwnSide"), { LinkSide } = await import("./LinkSide"), open = (side: typeof OwnSide) => { given = null; renderToStaticMarkup(createElement(side, { cards: {} })); return given as Given | null; };
beforeEach(() => { medicines = []; ready = "2026-12-01T06:00:00Z"; quiet = hush = false; });

describe("the three minutes together", () => {
  it("know who takes something that lowers their sugar, so that the help for low sugar is the right one", () => {
    expect(open(OwnSide)!.lowersSugar).toBe(false); medicines = [{ id: "m", name: "Insulin", ingredient: "insulin glargine", strength: null, times: ["21:00"], food: "any", active: true }]; expect(open(OwnSide)!.lowersSugar).toBe(true);
  });
  it("open on a rest after a danger sign: for the friend with a link, and for somebody with a Taal that isn't set up", () => {
    expect(open(LinkSide)!.bar).toBeUndefined(); quiet = true; expect(open(LinkSide)!.bar).toBe("try.rest.text"); expect(given!.resting).toBe(true); // 112 stands under those words ready = null; expect(open(OwnSide)!.bar).toBeUndefined(); hush = true; expect(open(OwnSide)!.bar).toBe("try.rest.text");
  });
  it("keep the quiet for the friend with a link, and tell their own Taal, if there is one here", async () => { open(LinkSide)!.onDanger("dizzy"); expect(quietHere).toHaveBeenCalledOnce(); await vi.waitFor(() => expect(markIfHere).toHaveBeenCalledWith("dizzy")); });
});
