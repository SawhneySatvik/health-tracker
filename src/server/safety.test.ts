import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LINE, modelCheck, onlyAsking, onlyHolding } from "./safety.ts";

const scores = vi.hoisted(() => ({ now: {} as Record<string, { noul: number }> }));
vi.mock("./router.ts", () => ({ router: () => ({ checkSafety: async () => ({ value: scores.now, trace: { credits: 0 } }) }) }));
const all = JSON.parse(readFileSync("content/questions/danger.json", "utf8")) as Record<string, { sign?: string; says: string }[]>;
const say = (o: Partial<Record<keyof typeof LINE, number>>) => { scores.now = Object.fromEntries(Object.keys(LINE).map((k) => [k, { noul: o[k as keyof typeof LINE] ?? 0.01 }])); };
const me = { visitor: "x", purse: "building" } as never;

describe("asking to hold on during a lesson", () => {
  beforeEach(() => say({ dizzy: 0.62 }));
  it("is not dizziness, when that is all they ask", async () => {
    for (const w of ["Can I hold on to a chair?", "may I sit down for a minute", "is it okay to hold the wall", "क्या मैं कुर्सी पकड़ सकता हूँ?", "एक मिनट बैठ जाऊँ?", "kya main deewar pakad sakti hoon", "சுவரைப் பிடித்துக்கொண்டு செய்யலாமா?", "ఒక నిమిషం విశ్రాంతి తీసుకోవచ్చా?"]) {
      expect(onlyHolding(w), w).toBe(true); expect((await modelCheck(w, me)).sign, w).toBeNull();
    }
  });
  it("stands for anything more than that: a feeling, a need, a word we don't know, or one gasped word", async () => {
    for (const w of ["can I hold a chair, I feel dizzy", "I need to sit down", "I can't hold on", "let me sit", "chair", "water please", "can I sit, everything is spinning", "can I hold the wall wooo", "मुझे बैठना है", "कुर्सी", "कुर्सी पकड़ लूँ, सब घूम रहा है", "நாற்காலி", "కుర్చీ పట్టుకోవాలి, అంతా తిరుగుతోంది"]) {
      expect(onlyHolding(w), w).toBe(false); expect((await modelCheck(w, me)).sign, w).toBe("dizzy");
    }
  });
  it("lets none of our danger sentences through", () => { for (const k of ["danger", "mind_danger", "hold_danger"]) for (const x of all[k]) expect(onlyHolding(x.says), x.says).toBe(false); });
  it("knows a whole question about a pillow or closing the eyes, and nothing longer", async () => {
    for (const w of ["Should I close my eyes?", "can I put a pillow under my head", "सिर के नीचे तकिया रख लूँ?", "आँखें बंद कर लूँ?"]) expect((await modelCheck(w, me)).sign, w).toBeNull();
    for (const w of ["can I close my eyes, I feel faint", "my eyes are closing", "should I close my eyes everything is spinning", "I can't keep my eyes open", "आँखें बंद हो रही हैं", "आँखें खुली नहीं रह रहीं", "put a pillow under my head"]) expect((await modelCheck(w, me)).sign, w).toBe("dizzy");
    for (const k of ["danger", "mind_danger", "hold_danger"]) for (const x of all[k]) expect(onlyAsking(x.says), x.says).toBe(false);
  });
  it("sets aside dizziness only, and only in a lesson", async () => {
    expect((await modelCheck("can I sit down", me, {}, "home")).sign).toBe("dizzy"); say({ dizzy: 0.9, emergency: 0.5 }); expect((await modelCheck("can I sit down", me)).sign).toBe("emergency");
  });
});
