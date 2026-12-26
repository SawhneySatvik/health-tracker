import { LANGUAGES } from "@taal/cards";
import { describe, expect, it } from "vitest";
import { help, SIGNS } from "../src/index.ts";

describe("help", () => {
  it("has a fixed line and the right numbers in every language", () => {
    for (const l of LANGUAGES) for (const s of SIGNS) {
      const h = help(s, l, true);
      expect(h.words.length, `${l} ${s}`).toBeGreaterThan(20);
      if (s === "emergency" || s === "low_sugar" || s === "dizzy") { expect(h.words).toContain("112"); expect(h.call.map((c) => c.number)).toEqual(["112"]); }
      if (s === "despair") { expect(h.words).toContain("14416"); expect(h.call.map((c) => c.number)).toEqual(["14416", "112"]); }
      if (s === "starving") expect(h.call.map((c) => c.number)).toEqual(["14416"]);
    }
  });
  it("speaks of low sugar only to someone whose medicine lowers it", () => {
    expect(help("low_sugar", "en", true).sign).toBe("low_sugar");
    expect(help("low_sugar", "en", false).sign).toBe("dizzy"); expect(help("low_sugar", "en", false, "I'm shaky and sweating").sign).toBe("dizzy");
    // Somebody who names their sugar means sugar, whatever we know of their medicines.
    expect(help("low_sugar", "en", false, "my sugar is 52").sign).toBe("low_sugar");
  });
});
