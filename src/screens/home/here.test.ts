import { afterEach, beforeEach, expect, it, vi } from "vitest";

const kept = new Map<string, string>(); let example = false;
vi.mock("@/device/example", () => ({ inExample: () => example }));
beforeEach(() => { kept.clear(); example = false; vi.stubGlobal("localStorage", { setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k), getItem: (k: string) => kept.get(k) ?? null }); });
afterEach(() => vi.unstubAllGlobals());
const { setHere } = await import("./here");

it("remembers a day of one's own, and forgets it with the day", () => { setHere(true); expect(kept.get("taal.here")).toBe("1"); setHere(false); expect(kept.size).toBe(0); });
it("the example leaves no trace: looking around as somebody made up neither sets it nor takes it away", () => {
  example = true; setHere(true); expect(kept.size).toBe(0);
  example = false; setHere(true); example = true; setHere(false); expect(kept.get("taal.here")).toBe("1");
});
