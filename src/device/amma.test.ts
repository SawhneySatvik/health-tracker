import { beforeEach, describe, expect, it, vi } from "vitest";
import { help, type Sign } from "@taal/rules";
import { ammaOf, keepAmma, numberOf, withAmma } from "./amma";

const kept = new Map<string, string>();
beforeEach(() => { kept.clear(); vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) }); });

describe("one person of your own to ring", () => {
  it("takes a number the way people write it", () => {
    expect(numberOf("+91 98765 43210")).toBe("+919876543210");
    expect(numberOf("(098765) 43-210")).toBe("09876543210");
    for (const no of ["", "112", "14416", "ring her", "98765abc", "1234567890123456", "+", "98765;43210", "*#06#"]) expect(numberOf(no)).toBeNull();
  });
  it("needs a name and a number", () => {
    expect(ammaOf("  Amma ", "98765 43210")).toEqual({ name: "Amma", number: "9876543210" });
    expect(ammaOf("", "9876543210")).toBeNull();
    expect([...ammaOf("ம".repeat(60), "9876543210")!.name]).toHaveLength(24);
  });
  it("is kept in this browser only, and goes when it is taken away", () => {
    expect(keepAmma({ name: "Amma", number: "9876543210" })).toBe(true); expect([...kept.keys()]).toEqual(["taal.amma"]);
    keepAmma(null); expect(kept.size).toBe(0);
  });
  it("stands below 112 and Tele-MANAS, never above, and never alone", () => {
    const amma = { name: "Amma", number: "9876543210" };
    for (const sign of ["emergency", "dizzy", "low_sugar", "despair", "starving"] as Sign[]) {
      const before = help(sign, "en", true).call, after = withAmma(before, amma);
      expect(after.slice(0, before.length)).toEqual(before); expect(after.at(-1)).toEqual(amma);
    }
    expect(withAmma(help("despair", "en", false).call, amma)[0].number).toBe("14416");
    expect(withAmma(help("emergency", "en", false).call, amma)[0].number).toBe("112");
    expect(withAmma([], amma)).toEqual([]);
    expect(withAmma(help("emergency", "en", false).call, null)).toEqual(help("emergency", "en", false).call);
  });
});
