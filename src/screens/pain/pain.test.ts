import { readFileSync, readdirSync } from "node:fs";
import * as THREE from "three";
import { Source, poseAt, restOf } from "@taal/body";
import { readCard, type Card } from "@taal/cards";
import { Entry, NOBODY, type PlanItem } from "@taal/store";
import { beforeAll, describe, expect, it } from "vitest";
import { afterDanger } from "@/device/danger";
import { newWeek, personOf, planToday, type Held } from "@/device/person";
import { knownPart } from "@/stage";
import { makeFigure, type Figure } from "@/stage/figure";
import { FIRST } from "@/stage/looks";
import { touched } from "@/stage/pick";
import { changes, dangerOf, GROUPS, lightOf, PLACES, placeAt, toLog, withoutDanger, type HowBad } from "./pain";

const cards = readdirSync("content/moves").filter((f) => /^[a-z0-9_]+\.yaml$/.test(f)).map((f) => readCard(readFileSync(`content/moves/${f}`, "utf8"), f.slice(0, -5)));
const words = JSON.parse(readFileSync("content/words/en.json", "utf8")) as Record<string, string>;

const now = new Date("2026-12-26T06:00:00Z"), line = { id: "0b8f0a64-9a53-4f0e-8a55-1f1b1d3f2a01", person_id: "0b8f0a64-9a53-4f0e-8a55-1f1b1d3f2a02", happened_at: now.toISOString(), day: "2026-12-26", replaces: null, gone: false };
const held = (...entries: Entry[]): Held => ({ profile: { ...NOBODY, ready_at: "2026-12-20T06:00:00Z", setup: { ...NOBODY.setup, goal: "stronger", minutes: 45, screen: [false, false, false, false, false, false, false, true] } } as Held["profile"], entries, now, zone: "Asia/Kolkata", cards });
const hurts = (part: string, side?: "left", how: HowBad = "lot") => Entry.parse({ ...line, ...toLog(part as "knee", side, how)! });

describe("the places on the list", () => {
  it("are all known to the rules, the light and the words", () => {
    const cared = new Set(cards.flatMap((c: Card) => [...c.not_today, ...c.caution.map((x) => x.who)]).map(String));
    for (const p of Object.values(PLACES)) {
      expect(words[`body.${p.id}`], p.id).toBeTruthy();
      expect(knownPart(lightOf(p.id, p.sided ? "left" : undefined)!), p.id).toBe(true);
      // the rules can do something about almost every part. For the others nothing hard is planned that day
      if (p.id !== "chest") expect(personOf(held(hurts(p.id))).facts.pain.some((x) => cared.has(x.part)), p.id).toBe(!["head", "belly", "upper_back"].includes(p.id));
    }
    expect(Object.values(GROUPS).flat().sort()).toEqual(Object.keys(PLACES).sort());
  });
  it("lights one side when a side was named, and both when it wasn't", () => { expect(lightOf("knee", "left")).toBe("left:knees"); expect(lightOf("knee")).toBe("knees"); expect(lightOf("knee", "both")).toBe("knees"); expect(lightOf("belly", "left")).toBe("belly"); });
});

describe("what is written down", () => {
  const how: HowBad[] = ["little", "lot", "stuck", "sharp"];
  it("is a pain the log accepts, for every place, side and answer", () => {
    for (const p of Object.values(PLACES)) for (const side of [undefined, "left", "right", "both"] as const) for (const h of how) {
      const log = toLog(p.id, side, h); if (p.id === "chest") { expect(log).toBeNull(); continue; }
      const e = Entry.parse({ ...line, ...log! });
      expect(e).toMatchObject({ kind: "pain", source: "tap", sure: "said", data: { part: p.id } });
      expect("side" in (log!.data)).toBe(Boolean(side && side !== "both" && p.sided));
    }
    expect(toLog("knee", "left", "sharp")!.data).toEqual({ part: "knee", side: "left", sharp: true }); expect(toLog("knee", "left", "stuck")!.data).toEqual({ part: "knee", side: "left", how_bad: 10 });
    expect(toLog("knee", undefined, "little")!.data.how_bad).toBeLessThan(toLog("knee", undefined, "lot")!.data.how_bad!);
  });
  it("puts danger first", () => {
    for (const h of how) expect(dangerOf("chest", h)).toBe("emergency");
    expect(dangerOf("chest")).toBe("emergency"); expect(dangerOf("knee")).toBeNull(); expect(dangerOf("knee", "little")).toBeNull(); expect(dangerOf("knee", "lot")).toBeNull(); expect(dangerOf("knee", "sharp")).toBe("sharp_pain"); expect(dangerOf("knee", "stuck")).toBe("sharp_pain");
  });
});

describe("a wrong tap", () => {
  const before = held().profile, zone = "Asia/Kolkata";
  it("is put back in full, after the chest and after a sharp pain", () => {
    for (const sign of ["emergency", "sharp_pain"] as const) {
      const after = { ...before, ...afterDanger(before, sign, now, zone) }; expect(after).not.toEqual(before);
      expect({ ...after, ...withoutDanger(after, before) }).toEqual(before);
    }
  });
  it("leaves the day over when it was over already", () => {
    const over = { ...before, ...afterDanger(before, "sharp_pain", new Date(+now - 3_600_000), zone) }, after = { ...over, ...afterDanger(over, "emergency", now, zone) };
    expect({ ...after, ...withoutDanger(after, over) }).toEqual(over);
  });
});

describe("what it changes today", () => {
  const item = (id: string, what: string, kind = "move"): PlanItem => ({ id, day: "2026-12-26", slot: "18:00", kind, what, why: [], state: "to_do", entry_id: null }) as PlanItem;
  it("says what is left out, what stands in for what, and what there is less of", () => {
    const before = [item("1", "squat 3x10"), item("2", "push_up 3x8"), item("3", "plank 3x20s"), item("4", "walk 20", "walk")], after = [item("1", "bridge 2x8"), item("3", "plank 2x20s"), item("4", "walk 20", "walk")];
    expect(changes(before, after)).toEqual({ out: [before[1]], instead: [[before[0], after[0]]], less: [after[1]] });
    expect(changes(before, before)).toBeNull();
  });
  it("is what the rules make of it, on a real day with knees in it", () => {
    const well = held(), plan = newWeek(well), day = plan.find((i) => /squat|lunge/.test(i.what))!.day, on = (h: Held) => planToday({ ...h, now: new Date(`${day}T06:00:00Z`), entries: h.entries.map((e) => ({ ...e, day, happened_at: `${day}T05:00:00.000Z` })) }, plan).items;
    const c = changes(on(well), on(held(hurts("knee", "left"))))!; expect(c.out.length + c.instead.length).toBeGreaterThan(0); expect([...c.out, ...c.instead.map(([a]) => a)].some((i) => /squat|lunge/.test(i.what))).toBe(true);
    expect(changes(on(well), on(held(hurts("wrist"))))?.instead.every(([, b]) => !/squat/.test(b.what)) ?? true).toBe(true);
  });
});

describe("a tap on the body", () => {
  const card = cards.find((c) => c.id === "mountain")!, bodies: Partial<Record<"man" | "woman", Figure>> = {};
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 20); cam.position.set(0, 0.95, 5.3); cam.lookAt(0, 0.95, 0); cam.updateMatrixWorld();
  const view = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  beforeAll(() => {
    const bin = readFileSync("public/body/person.bin"), source = new Source(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength) as ArrayBuffer, JSON.parse(readFileSync("public/body/person.json", "utf8")));
    for (const who of ["man", "woman"] as const) bodies[who] = makeFigure(source, FIRST[who], 100, 0, { uShadeM: { value: 0 }, uEcho: { value: 0 } } as never);
  });
  /** Taps where a joint is drawn, or a little off it, in metres up and to the person's left. */
  const tap = (who: "man" | "woman", back: boolean, joint: string, up = 0, left = 0) => {
    const f = bodies[who]!, yaw = back ? Math.PI : 0, bones = poseAt(card, { moment: "stay", through: 0.5, side: "both" }, FIRST[who]), at = bones[joint].at; f.bones.set(FIRST[who], bones, yaw);
    const skins = f.solid.children.map((m) => { const g = (m as THREE.Mesh).geometry; return { positions: g.attributes.position.array, normals: g.attributes.normal.array, joints: g.attributes.joints.array, weights: g.attributes.weights.array, indices: g.index!.array }; });
    const p = new THREE.Vector3((back ? -1 : 1) * (at[0] + left), at[1] + up, (back ? -1 : 1) * at[2]).applyMatrix4(view), hit = touched(skins, f.bones.data, view.elements, p.x, p.y, 0.03);
    return hit && placeAt({ ...hit, joints: restOf(FIRST[who]).joints });
  };
  it.each(["man", "woman"] as const)("finds the place on the %s's body, on the right side of it", (who) => {
    for (const [s, side] of [["l", "left"], ["r", "right"]] as const) {
      const out = s === "l" ? 1 : -1;
      for (const back of [false, true]) {
        expect(tap(who, back, `calf_${s}`)).toEqual({ part: "knee", side }); expect(tap(who, back, `lowerarm_${s}`)).toEqual({ part: "elbow", side }); expect(tap(who, back, `upperarm_${s}`)).toEqual({ part: "shoulder", side }); expect(tap(who, back, `hand_${s}`)).toEqual({ part: "wrist", side });
        expect(tap(who, back, `thigh_${s}`, -0.2)).toEqual({ part: "thigh", side }); expect(tap(who, back, `calf_${s}`, -0.18)).toEqual({ part: back ? "calf" : "shin", side }); expect(tap(who, back, `middle_01_${s}`)).toEqual({ part: "hand", side });
        expect(tap(who, back, `foot_${s}`, 0.035)).toEqual({ part: "ankle", side });
      }
      expect(tap(who, false, `ball_${s}`)).toEqual({ part: "foot", side });
      expect(tap(who, true, `thigh_${s}`, -0.02, out * 0.02)).toEqual({ part: "hip", side });
      expect(tap(who, false, "spine_03", 0.1, out * 0.07)).toEqual({ part: "chest" }); expect(tap(who, true, "spine_03", 0.08, out * 0.06)).toEqual({ part: "upper_back" });
    }
    expect(tap(who, false, "head", 0.06)).toEqual({ part: "head" }); expect(tap(who, true, "neck_01", 0.06)).toEqual({ part: "neck" }); expect(tap(who, false, "spine_01", 0.02)).toEqual({ part: "belly" }); expect(tap(who, true, "spine_01")).toEqual({ part: "lower_back" }); expect(tap(who, true, "pelvis", 0.05, 0.05)).toEqual({ part: "lower_back" });
  });
  it.each(["man", "woman"] as const)("calls the whole front of the %s's chest the chest, never a shoulder", (who) => { for (const left of [-0.08, -0.04, 0, 0.04, 0.08]) for (const up of [0.02, 0.06, 0.1, 0.14]) expect(tap(who, false, "spine_03", up, left), `${left} ${up}`).toEqual({ part: "chest" }); });
  it("finds nothing beside the body, and a thin arm from close by", () => { expect(tap("man", false, "head", 0, 0.6)).toBeNull(); expect(tap("woman", false, "lowerarm_l", 0, 0.055)).toEqual({ part: "elbow", side: "left" }); });
});
