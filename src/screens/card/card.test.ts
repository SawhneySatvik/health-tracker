import { describe, expect, it } from "vitest";
import type { Entry } from "@taal/store";
import { drawCard, HIGH, sizeFor, whole, WIDE } from "./draw";
import { numbersOf, placeOf, SEEN } from "./week";

const entry = (day: string, kind: string, data: object, more = {}) => ({ id: `${day}${kind}`, day, kind, data, happened_at: `${day}T06:00:00Z`, source: "tap", sure: "said", ...more }) as unknown as Entry;
const now = new Date("2026-12-28T06:00:00Z"), zone = "Asia/Kolkata", today = "2026-12-28", set = { move: "squat", card_version: 1, reps: 8 };

describe("the weekly card", () => {
  it("counts days with a movement in the last seven, each once, and nothing else", () => {
    const all = [entry("2026-12-28", "set", set), entry("2026-12-28", "set", set, { id: "b" }), entry("2026-12-22", "set", set), entry("2026-12-21", "set", set), entry("2026-12-25", "weight", { kg: 71.3 }), entry("2026-12-26", "meal", {}), entry("2026-12-27", "set", set, { sure: "guess" }), entry("2026-12-24", "set", set, { gone: true })];
    const came = [{ id: "1", what: "proud" as const, day: "2026-12-28", seen: true }, { id: "2", what: "go" as const, day: "2026-12-20", seen: true }];
    expect(numbersOf(all, [], came, now, zone, today)).toEqual({ from: "2026-12-22", to: today, days: 2, cheers: 1 });
  });
  it("has another place each week, and every one can be reached", () => {
    expect(placeOf("2026-12-28", 0)).not.toBe(placeOf("2027-01-04", 0));
    expect(new Set(SEEN.map((_, n) => placeOf(today, n))).size).toBe(SEEN.length);
  });
  it("writes only what it was given, and stays inside the picture", () => {
    const words: { text: string; x: number; y: number; right: boolean; wide: number }[] = [], boxes: number[][] = [];
    const c = { font: "", textAlign: "left", set fillStyle(_: unknown) {}, measureText(t: string) { return { width: t.length * Number(/(\d+)px/.exec(this.font)![1]) * 0.6 }; }, fillText(text: string, x: number, y: number) { words.push({ text, x, y, right: this.textAlign === "right", wide: this.measureText(text).width }); }, fillRect: (...b: number[]) => boxes.push(b), drawImage() {}, createLinearGradient: () => ({ addColorStop() {} }) };
    const colours = { page: "#000000", ink: "#fff", soft: "#aaa", lit: "#fc9" };
    drawCard(c as unknown as CanvasRenderingContext2D, { width: 1600, height: 1000 } as HTMLImageElement, [0.4, 0.5], { days: 7, label: "எழுத்துகள் நிறைந்த மிக நீளமான ஒரு வரி", cheers: "ഇരുപത് തവണ ഒരാൾ പ്രോത്സാഹിപ്പിച്ചു എന്ന നീണ്ട വരി", when: "22 – 28 Dec", name: "Taal", font: "x", tall: true, colours });
    expect(words.map((w) => w.text)).toEqual(["Taal", "22 – 28 Dec", "ഇരുപത് തവണ ഒരാൾ പ്രോത്സാഹിപ്പിച്ചു എന്ന നീണ്ട വരി", "7", "எழுத்துகள் நிறைந்த மிக நீளமான ஒரு வரி"]);
    for (const w of words) { expect(w.right ? w.x - w.wide : w.x, w.text).toBeGreaterThanOrEqual(0); expect(w.right ? w.x : w.x + w.wide, w.text).toBeLessThanOrEqual(WIDE); expect(w.y).toBeLessThan(HIGH); }
    const squares = boxes.filter((b) => b[2] === 116); expect(squares).toHaveLength(7); for (const [x, , w] of squares) expect(x + w).toBeLessThanOrEqual(WIDE);
  });
  it("makes a long line smaller, but not without end", () => { expect(sizeFor((s) => s * 10, 500, 84)).toBe(50); expect(sizeFor(() => 9_999, 500, 84)).toBe(28); });
  it("is all picture above and all page below", () => { expect(whole(0)).toBe(1); expect(whole(HIGH)).toBe(0); });
});
