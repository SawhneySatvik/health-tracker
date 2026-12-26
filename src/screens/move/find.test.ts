import { readdirSync, readFileSync } from "node:fs";
import { readCard } from "@taal/cards";
import { LIBRARY, mainOf } from "@taal/rules";
import { describe, expect, it } from "vitest";
import en from "../../../content/words/en.json";
import hi from "../../../content/words/hi.json";
import { findMoves, GROUPS, inGroup } from "./find";

const cards = readdirSync("content/moves").filter((f) => /^[a-z_]+\.yaml$/.test(f)).flatMap((f) => { try { return [readCard(readFileSync(`content/moves/${f}`, "utf8"), f.slice(0, -5))]; } catch { return []; } });
const ids = (q: string, g: (typeof GROUPS)[number] = "all") => findMoves(cards, g, q).map((c) => c.id);

describe("finding a movement", () => {
  it("shows everything we know when nothing is asked", () => expect(ids("").toSorted()).toEqual(cards.map((c) => c.id).filter((id) => LIBRARY[id]).toSorted()));
  it("finds by name, half a name, and a name in Hindi", () => {
    expect(ids("one-arm row")[0]).toBe("one_arm_row"); expect(ids("sumo")).toEqual(["sumo_squat"]); expect(ids("डंबल रो")).toContain("one_arm_row"); expect(ids("dand")).toContain("dand");
  });
  it("answers what can be done with something in the room", () => {
    for (const q of ["What can I do with a chair?", "chair", "chai r".replace(" ", ""), "कुर्सी के साथ क्या कर सकता हूँ"]) { const got = ids(q); expect(got, q).toContain("sit_to_stand"); expect(got.every((id) => cards.find((c) => c.id === id)!.kit.includes("chair")), q).toBe(true); }
    expect(ids("wall")).toEqual(expect.arrayContaining(["wall_push_up", "wall_sit"]));
  });
  it("answers for a part of the body, in both languages", () => { expect(ids("back")).toContain("one_arm_row"); expect(ids("पीठ")).toContain("one_arm_row"); expect(ids("belly")).toContain("plank"); expect(ids("back")).not.toContain("wall_sit"); });
  it("needs both when both are asked", () => { const got = ids("legs with a chair"); expect(got).toContain("sit_to_stand"); expect(got).not.toContain("squat"); });
  it("leaves out furniture and weights when there is nothing", () => { const got = ids("nothing"); expect(got).toContain("squat"); expect(got).not.toContain("one_arm_row"); });
  it("has nothing for nonsense", () => expect(ids("zebra")).toEqual([]));
  it("has a word for every muscle and every thing a movement names", () => {
    const wanted = [...new Set(cards.flatMap((c) => [...mainOf(c).map((m) => `muscle.${m}`), ...c.kit.map((k) => `kit.${k}`)]))];
    expect(wanted.filter((k) => !(k in en) || !(k in hi))).toEqual([]);
  });
  it("puts every movement in one group besides all", () => { for (const c of cards) if (LIBRARY[c.id]) expect(GROUPS.filter((g) => g !== "all" && inGroup(c, g)), c.id).toHaveLength(1); });
});
