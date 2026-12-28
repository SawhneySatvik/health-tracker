import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });
const fresh = async () => { vi.resetModules(); return (await import("./switches")).SWITCHES; };
const code = readFileSync(new URL("./switches.ts", import.meta.url), "utf8"), names = [...code.matchAll(/process\.env\.(\w+)/g)].map((m) => m[1]);

describe("the switches", () => {
  it("are all off when nothing is set", async () => {
    names.forEach((n) => vi.stubEnv(n, undefined));
    expect(Object.values(await fresh()).filter(Boolean)).toEqual([]);
  });
  it("turn on only for the word on", async () => {
    names.forEach((n) => vi.stubEnv(n, undefined));
    vi.stubEnv("NEXT_PUBLIC_TAAL_CAMERA", "true");
    expect((await fresh()).camera).toBe(false);
    vi.stubEnv("NEXT_PUBLIC_TAAL_CAMERA", "on");
    expect(await fresh()).toMatchObject({ camera: true, buddy: false });
  });
  it("are all named in .env.example, and one setting turns one part", async () => {
    const example = readFileSync(new URL("../.env.example", import.meta.url), "utf8");
    expect(names.filter((n) => !example.includes(n))).toEqual([]);
    expect(new Set(names).size).toBe(Object.keys(await fresh()).length);
  });
});
