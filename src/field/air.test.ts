import { describe, expect, it } from "vitest";
import { airs, NO_AIR, TABLE, TEMPLE, WATER } from "./air";
import { COMMON } from "./noise";
import { FILMED, placeOf } from "./places";

describe("the air of the calm pages", () => {
  it("is there for every place that has a film or a table, and never for a still of an empty room", () => {
    for (const p of FILMED) { const [kind, ground, x, y] = placeOf(p).air; expect(kind, p).toBeGreaterThan(0); for (const v of [ground, x, y]) expect(Math.abs(v), p).toBeLessThanOrEqual(1); }
    for (const p of ["shore", "hall", "lunge"] as const) expect(placeOf(p).air).toBe(NO_AIR);
    expect(placeOf("bank").air[0]).toBe(WATER); expect(placeOf("temple").air[0]).toBe(TEMPLE); expect(placeOf("thali").air[0]).toBe(TABLE);
  });
  it("leaves every picture alone while its switch is off", () => {
    expect(airs(false)).toBe("\nvec3 fromA(vec2 p){vec2 u=uv(p);return grade(texture(A,u).rgb,u,FA,dA);}\nvec3 fromB(vec2 p){vec2 u=uv(p);return grade(texture(B,u).rgb,u,FB,dB);}\n");
    if (process.env.NEXT_PUBLIC_TAAL_PLACES !== "on") { expect(COMMON).toContain(airs(false)); expect(COMMON).not.toContain("breathe"); }
  });
  it("only moves with the clock that stands still for someone who asked for less movement", () => { const s = airs(true); expect(s).not.toMatch(/uTime|performance|gl_FragCoord/); expect(s.split("{").length).toBe(s.split("}").length); });
});
