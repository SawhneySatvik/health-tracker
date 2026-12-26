import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { callerOf } from "./router.ts";
import { codeOf, PASS, PASS_MINUTES, passFor, signedInCode } from "./who.ts";

const ME = "11111111-1111-4111-8111-111111111111", env = { SUPABASE_SECRET_KEY: "a key" }, now = Date.UTC(2026, 11, 27, 6), wearing = (pass: string | null, more = {}) => new Request("http://x/", { headers: { cookie: `other=1; ${PASS}=${pass}; last=2`, ...more } });
afterEach(() => vi.unstubAllEnvs());

describe("the pass for talk", () => {
  it("says who is signed in by the same one-way code as the database, for half an hour", () => {
    const pass = passFor(ME, env, now)!;
    expect(signedInCode(wearing(pass), env, now + 1)).toBe(createHash("sha256").update(`taal:${ME}`).digest("hex").slice(0, 16));
    expect(pass).not.toContain(ME);
    expect(signedInCode(wearing(pass), env, now + PASS_MINUTES * 60_000)).toBeNull();
  });
  it("counts as nobody when it was changed, made with another key, or made up", () => {
    const pass = passFor(ME, env, now)!, [code, until, sign] = pass.split(".");
    for (const bad of [`${codeOf("someone")}.${until}.${sign}`, `${code}.${Number(until) + 1}.${sign}`, `${code}.${until}.${"A".repeat(43)}`, `${code}.${until}`, `${code}.${until}.`, "", "undefined", passFor(ME, { SUPABASE_SECRET_KEY: "another" }, now)])
      expect(signedInCode(wearing(bad), env, now), String(bad)).toBeNull();
    expect(signedInCode(wearing(pass), {}, now)).toBeNull(); expect(passFor(ME, {}, now)).toBeNull();
    expect(signedInCode(new Request("http://x/"), env, now)).toBeNull();
  });
  it("gives the routes that talk a signed-in caller, and an address mark to everyone else", () => {
    vi.stubEnv("SUPABASE_SECRET_KEY", env.SUPABASE_SECRET_KEY);
    const pass = passFor(ME, env, now), at = new Date(now);
    expect(callerOf(wearing(pass), at)).toEqual({ visitor: codeOf(ME), signedIn: true, purse: "building" });
    const guest = callerOf(new Request("http://x/"), at);
    expect(guest.signedIn).toBeUndefined();
    // What a browser says about itself changes nothing.
    expect(callerOf(wearing(`${codeOf(ME)}.${now + 9_999}.${"x".repeat(43)}`, { "x-taal-person": ME, authorization: `Bearer ${ME}`, "x-signed-in": "true" }), at)).toEqual(guest);
  });
});
