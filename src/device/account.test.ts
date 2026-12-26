import { describe, expect, it } from "vitest";
import { stageOf, type Answer, type Here } from "./accountStage.ts";

const guest: Here = { local: true, id: "g", name: null, empty: false }, fresh = { ...guest, empty: true }, mine: Here = { local: false, id: "me", name: "meena@example.com", empty: false };
const out: Answer = { ready: true, in: false }, signed: Answer = { ready: true, in: true, id: "me", name: "meena@example.com", agreed: false }, yes = { ...signed, agreed: true };

describe("where someone stands with their account", () => {
  it("a guest stays a guest, and can sign in only where that is ready", () => {
    expect(stageOf(out, guest)).toBe("out"); expect(stageOf({ ready: false, in: false }, guest)).toBe("off"); expect(stageOf({ in: false }, guest)).toBe("off");
  });
  it("signed in is not yet a yes, and a yes is not yet a join", () => {
    expect(stageOf(signed, guest)).toBe("ask"); expect(stageOf(signed, fresh)).toBe("ask");
    expect(stageOf(yes, guest)).toBe("join"); expect(stageOf(yes, fresh)).toBe("fetch"); expect(stageOf(yes, mine)).toBe("on");
  });
  it("a yes taken back stops a joined device", () => { expect(stageOf(signed, mine)).toBe("paused"); });
  it("never mixes two people, with or without a yes", () => {
    for (const a of [signed, yes]) expect(stageOf({ ...a, id: "arjun", name: "arjun@example.com" }, mine)).toBe("other");
    expect(stageOf({ ...yes, id: "arjun", name: null }, { ...mine, name: null })).toBe("other");
  });
  it("tells a sign-in that ran out from an account that was deleted", () => {
    expect(stageOf(out, mine)).toBe("ended"); expect(stageOf({ ready: false, in: false }, mine)).toBe("ended"); expect(stageOf({ ...out, gone: true }, mine)).toBe("gone");
    expect(stageOf(out, { ...mine, gone: true })).toBe("gone"); // Asked again later, when the old sign-in is long out of the browser.
    expect(stageOf({ ...yes, id: "new" }, mine)).toBe("gone");
    expect(stageOf({ ...out, gone: true }, guest)).toBe("out");
  });
});
