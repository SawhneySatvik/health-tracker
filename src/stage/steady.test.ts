import { readFileSync, readdirSync } from "node:fs";
import { poseAt, type Skeleton } from "@taal/body";
import { readCard } from "@taal/cards";
import { describe, expect, it } from "vitest";
import { PEOPLE } from "../../packages/body/test/people.ts";
import { EVENED, Steady } from "./steady.ts";

const DT = 1 / 30, card = (id: string) => readCard(readFileSync(`content/moves/${id}.yaml`, "utf8"), id), man = PEOPLE.average_man;
const far = (a: Skeleton, b: Skeleton, k: string) => Math.hypot(...[0, 1, 2].map((i) => a[k].at[i] - b[k].at[i]));
/** Every picture of one rep as the stage would ask for it, before and after. */
function rep(id: string, person: (typeof PEOPLE)[keyof typeof PEOPLE]) {
  const c = card(id), steady = new Steady(), out: { asked: Skeleton; drawn: Skeleton }[] = [];
  for (const m of c.moments) for (let i = 1, n = Math.max(2, Math.round(Math.min(m.seconds, 4) / DT)); i <= n; i++) { const asked = poseAt(c, { moment: m.id, through: i / n, side: c.sides === "both" ? "both" : "left" }, person); out.push({ asked, drawn: steady.next(asked, DT) }); }
  return out;
}
/** The largest step of any joint beyond its own speed, in centimetres. */
const step = (all: Skeleton[]) => Math.max(...all.slice(2).flatMap((s, i) => Object.keys(s).map((k) => (far(s, all[i + 1], k) - far(all[i + 1], all[i], k)) * 100)));

describe("a knee that is suddenly somewhere else", () => {
  it("is drawn on its way there", () => {
    const all = rep("cossack_squat", man), asked = step(all.map((x) => x.asked)), drawn = step(all.map((x) => x.drawn));
    expect(asked).toBeGreaterThan(8); expect(drawn).toBeLessThan(3.5);
  });
  it("is where it should be soon after", () => {
    const steady = new Steady(), at = (x: number): Skeleton => ({ knee: { at: [x, 0, 0], turn: [0, 0, 0, 1] } });
    for (let i = 0; i < 3; i++) steady.next(at(0), DT);
    const seen = Array.from({ length: 15 }, () => steady.next(at(0.1), DT).knee.at[0]);
    expect(seen[0]).toBeLessThan(0.001); expect(seen[4]).toBeGreaterThan(0.06); expect(seen[14]).toBeCloseTo(0.1, 2);
    for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeGreaterThanOrEqual(seen[i - 1]);
  });
  it("nothing is carried over from another movement", () => {
    const steady = new Steady(), a = poseAt(card("squat"), { moment: card("squat").moments[0].id, through: 1, side: "both" }, man), b = poseAt(card("cobra"), { moment: card("cobra").moments[0].id, through: 1, side: "both" }, man);
    steady.next(a, DT); steady.next(a, DT); steady.forget(); expect(steady.next(b, DT)).toBe(b);
  });
});

it("every movement that is evened out has a card", () => {
  const made = new Set(readdirSync("content/moves").map((f) => f.replace(".yaml", ""))); expect([...EVENED].filter((id) => !made.has(id))).toEqual([]);
});
