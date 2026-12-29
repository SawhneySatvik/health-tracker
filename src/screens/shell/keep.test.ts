import { existsSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SHORT } from "./keep";

describe("what a phone keeps for when there is no signal", () => {
  it("asks for the short list exactly where there is one, and never for a file that isn't there", () => {
    const dir = "public/lines", there = readdirSync(dir).filter((l) => existsSync(`${dir}/${l}/first.json`));
    expect(there.length).toBeGreaterThan(0);
    expect([...SHORT].sort()).toEqual(there.sort());
  });
});
