import type { Language } from "@taal/cards";
import { describe, expect, it } from "vitest";
import { amountAt, lengths, numbersIn } from "./numbers.ts";
import { tokens, WORDS } from "./words.ts";
import { plain } from "@taal/rules";

const nums = (s: string, l: Language = "hi") => { const t = tokens(s); return numbersIn(t, { from: 0, to: t.length }, l).map((n) => n.n); };
const amount = (s: string, l: Language = "hi") => { const a = amountAt(tokens(s), 0, l); return a && `${a.n} ${a.unit ?? "-"}`; };
const long = (s: string, l: Language = "hi") => { const t = tokens(s); return lengths(t, { from: 0, to: t.length }, l).map((n) => n.n); };

describe("numbers", () => {
  it("reads digits in any script", () => { expect(nums("142/90, pulse 78")).toEqual([142, 90, 78]); expect(nums("१२८ बटा ८४")).toEqual([128, 84]); expect(nums("௧௨௦")).toEqual([120]); expect(nums("71.4 kg")).toEqual([71.4]); expect(nums("1/2 cup, 1½ glass, 1,000 ml")).toEqual([0.5, 1.5, 1000]); });
  it("reads Hindi words", () => { expect(nums("एक सौ तीस बटा पचासी")).toEqual([130, 85]); expect(nums("साढ़े बहत्तर किलो")).toEqual([72.5]); expect(nums("ढाई सौ ग्राम")).toEqual([250]); expect(nums("dedh katori")).toEqual([1.5]); expect(nums("saadhe teen sau")).toEqual([350]); expect(nums("ek sau tees")).toEqual([130]); expect(nums("sava litre")).toEqual([1.25]); });
  it("reads English words", () => { expect(nums("seven and a half", "en")).toEqual([7.5]); expect(nums("one hundred and thirty five over eighty two", "en")).toEqual([135, 82]); expect(nums("half a", "en")).toEqual([0.5]); expect(nums("a couple of", "en")).toEqual([2]); expect(nums("seventy one", "en")).toEqual([71]); });
  it("reads Tamil and Telugu words", () => { expect(nums("நூத்தி முப்பத்தி அஞ்சு", "ta")).toEqual([135]); expect(nums("ஒன்றரை", "ta")).toEqual([1.5]); expect(nums("moonu", "ta")).toEqual([3]); expect(nums("నూట ముప్పై ఐదు", "te")).toEqual([135]); expect(nums("ఒకటిన్నర", "te")).toEqual([1.5]); expect(nums("enimidi", "te")).toEqual([8]); });
  it("keeps the number of a bus out of it", () => { expect(nums("23C bus", "ta")).toEqual([]); expect(nums("500ml", "en")).toEqual([500]); expect(nums("BP130/85", "en")).toEqual([130, 85]); });
  it("never lets one word be two numbers in one language", () => {
    for (const [l, by] of Object.entries(WORDS.numbers)) { const seen = new Map<string, string>(), twice: string[] = [];
      for (const [n, words] of Object.entries(by)) for (const w of words.split(",").map((w) => plain(w).join(" "))) { if (seen.has(w) && seen.get(w) !== n) twice.push(`${l} ${w}: ${seen.get(w)}, ${n}`); seen.set(w, n); }
      expect(twice).toEqual([]); }
  });
});
describe("amounts", () => {
  it("reads a number with its measure", () => { expect(amount("aadha katori chawal")).toBe("0.5 katori"); expect(amount("2 rotis")).toBe("2 -"); expect(amount("half a katori rice", "en")).toBe("0.5 katori"); expect(amount("a big glass of milk", "en")).toBe("1 glass"); expect(amount("200 ml", "en")).toBe("200 ml"); expect(amount("రెండు స్పూన్ల", "te")).toBe("2 spoon"); expect(amount("plate biryani", "en")).toBe("1 plate"); expect(amount("chawal")).toBeNull(); });
  it("knows when two numbers were said", () => { expect(amountAt(tokens("do teen roti"), 0, "hi")).toMatchObject({ n: 2, two: true }); });
});
describe("lengths of time", () => {
  it("tells hours from o'clock", () => { expect(long("6 ghante")).toEqual([360]); expect(long("ஆறு மணி நேரம்", "ta")).toEqual([360]); expect(long("10 மணிக்கு", "ta")).toEqual([]); expect(long("7 గంటలకు", "te")).toEqual([]); expect(long("ఏడు గంటలు", "te")).toEqual([420]); expect(long("aadha ghanta")).toEqual([30]); expect(long("అరగంట", "te")).toEqual([30]); expect(long("half an hour", "en")).toEqual([30]); expect(long("1 hour 20 minutes", "en")).toEqual([80]); expect(long("7 and a half hours", "en")).toEqual([450]); expect(long("అర గంట", "te")).toEqual([30]); });
  it("takes no number from hours that weren't counted", () => { expect(long("hours of sleep", "en")).toEqual([]); expect(long("an hour ago", "en")).toEqual([60]); expect(long("గంట క్రితం", "te")).toEqual([60]); });
});
