import { describe, expect, it } from "vitest";
import { bigToeKept, DoctorAsk, hide, inLetters, marksKept, sidesKept, lettersOf, MOST_LINES, needsWords, numbersIn, sameNumbers, unhide, wholly } from "./doctor-turn.ts";

const medicine = (w: string) => /^(crocin|metformin)$/i.test(w);
const line = "Numb toes for 3 weeks, worse after Telma 40 at 9:30 pm, BP 150/95 then", hidden = hide(line, ["Telma 40", "Asha"], medicine)!;

describe("what never leaves the device", () => {
  it("takes out names, medicines, numbers, units and times, and puts them back", () => {
    expect(hidden).toEqual({ line: "Numb toes for <A> weeks, worse after <B> at <C>, BP <D> then", kept: ["3", "Telma 40", "9:30 pm", "150/95"] });
    expect(unhide(line, hidden, hidden.line)).toBe(line);
  });
  it("knows a medicine that isn't on their list, a dose stuck to its unit, and a name inside a longer word", () => {
    expect(hide("Rash from Crocin 650mg", [], medicine)).toEqual({ line: "Rash from <A> <B>", kept: ["Crocin", "650mg"] });
    expect(hide("Ashamed of my weight", ["Asha"])!.line).toBe("Ashamed of my weight");
    expect(hide("आशा को ३ हफ़्ते से दर्द, 5 g नमक", ["आशा"])).toEqual({ line: "<A> को <B> हफ़्ते से दर्द, <C> नमक", kept: ["आशा", "३", "5 g"] });
    expect(hide("5 grapes make me itch", [])!.kept).toEqual(["5"]);
  });
  it("leaves a line alone when it holds something like a mark, or far too many numbers", () => { expect(hide("sugar <70 at night", [])).toBeNull(); expect(hide(Array.from({ length: 27 }, (_, i) => `a${i}`).join(" "), [])).toBeNull(); });
  it("is refused by the server too, in any script", () => {
    for (const bad of ["knee for 3 weeks", "घुटना ३ हफ़्ते", "ஓ௩", "", "x".repeat(201)]) expect(DoctorAsk.safeParse({ to: "ta", lines: [bad] }).success, bad).toBe(false);
    expect(DoctorAsk.safeParse({ to: "ta", lines: [hidden.line] }).success).toBe(true);
    expect(DoctorAsk.safeParse({ to: "fr", lines: ["knee"] }).success).toBe(false); expect(DoctorAsk.safeParse({ to: "ta", lines: Array(MOST_LINES + 1).fill("knee") }).success).toBe(false);
    expect(DoctorAsk.safeParse({ to: "ta", lines: Array(10).fill("k".repeat(190)) }).success).toBe(false); expect(DoctorAsk.safeParse({ to: "ta", lines: ["knee"], more: 1 }).success).toBe(false);
  });
});
describe("what is checked when it comes back", () => {
  it("lets marks move, and nothing else happen to them", () => {
    const sent = "for <A> weeks after <B>";
    expect(marksKept(sent, "<B> के बाद <A> हफ़्ते")).toBe(true);
    for (const bad of ["<A> हफ़्ते", "<A> <A> <B>", "<A> <B> <C>", "एक हफ़्ते <B>", "<A> <b>", "<A> <B", "<A> <B> 3", "<A> <B> ३"]) expect(marksKept(sent, bad), bad).toBe(false);
  });
  it("shows nothing when a mark is lost, as really happened: 'for {1} weeks' came back as 'for one week'", () => {
    expect(unhide(line, hidden, "ஒரு வாரமா <B> <C> <D>")).toBeNull(); expect(unhide(line, hidden, null)).toBeNull(); expect(unhide(line, hidden, "")).toBeNull();
    expect(unhide(line, hidden, "<D> <C> <B> <A> வாரம்")).toBe("150/95 9:30 pm Telma 40 3 வாரம்");
  });
  it("compares numbers whatever script they are in, and whatever place", () => {
    expect(numbersIn("१२ दिन, 6.5 घंटे, 120/80")).toEqual(["12", "120/80", "6.5"]);
    expect(sameNumbers("14 of 30 nights", "౩౦ లో ౧౪")).toBe(true); expect(sameNumbers("14 of 30 nights", "౩౦ లో ౧౫")).toBe(false);
    expect(sameNumbers("136/84", "84/136")).toBe(false); expect(sameNumbers("3 weeks", "one week")).toBe(false); expect(sameNumbers("3", "3 3")).toBe(false);
  });
  it("knows whose letters they are", () => {
    expect(inLetters("knee pain <A>", "ta")).toBe(0); expect(inLetters("முழங்கால் வலி", "ta")).toBe(1); expect(needsWords("முழங்கால் வலி", "ta")).toBe(false); expect(needsWords("<A> <B>", "ta")).toBe(false); expect(needsWords("peanuts", "od")).toBe(true); expect(needsWords("peanuts", "en")).toBe(false);
  });
});

describe("left and right", () => {
  it("must be there again, in any of the languages", () => {
    // Really happened: in Odia "right ear" came back as the ear that is correct.
    expect(sidesKept("Ringing in right ear at night", "ରାତିରେ ଠିକ୍ କାନରେ ବାଜିବା")).toBe(false); expect(sidesKept("Ringing in right ear at night", "ରାତିରେ ଡାହାଣ କାନରେ ବାଜିବା")).toBe(true);
    for (const l of ["बाएँ पैर में दर्द", "डाव्या पायात दुखतं", "বাঁ পায়ে ব্যথা", "இடது காலில் வலி", "ఎడమ కాలు నొప్పి", "ડાબા પગમાં દુખાવો", "ಎಡಗಾಲಿನಲ್ಲಿ ನೋವು", "ഇടത്തെ കാലിൽ വേദന", "ਖੱਬੇ ਪੈਰ ਵਿੱਚ ਦਰਦ", "ବାମ ଗୋଡ଼ରେ ଯନ୍ତ୍ରଣା", "Left foot में दर्द"]) { expect(sidesKept("Pain in left foot", l), l).toBe(true); expect(sidesKept("Pain in right foot", l), l).toBe(false); }
    for (const l of ["दाहिने पैर में दर्द", "उजव्या पायात", "ডান পায়ে", "வலது காலில்", "కుడి కాలు", "જમણા પગમાં", "ಬಲಗಾಲಿನಲ್ಲಿ", "വലത്തെ കാലിൽ", "ਸੱਜੇ ਪੈਰ", "ଡାହାଣ ଗୋଡ଼ରେ"]) { expect(sidesKept("Pain in right foot", l), l).toBe(true); expect(sidesKept("Pain in the foot", l), l).toBe(false); }
  });
  it("don't matter where neither is named", () => { expect(sidesKept("Raw peanuts", "कच्ची मूँगफली")).toBe(true); expect(sidesKept("बाएँ घुटने में दर्द", "Pain in left knee")).toBe(true); });
});

describe("what the comparing model let past", () => {
  // Both really happened on 27 December.
  it("toes are not big toes", () => {
    expect(bigToeKept("Numb toes in left foot for <A> weeks", "ડાબા પગના અંગૂઠા <A> અઠવાડિયાથી સુન્ન છે.")).toBe(false);
    for (const l of ["बाएँ पैर की उँगलियाँ", "डाव्या पायाची बोटे", "বাম পায়ের আঙুলগুলো", "இடது கால்விரல்கள்", "ఎడమ కాలి వేళ్లు", "ಎಡಗಾಲಿನ ಬೆರಳುಗಳು", "ഇടത് കാൽവിരലുകൾ", "ਖੱਬੇ ਪੈਰ ਦੀਆਂ ਉਂਗਲਾਂ", "ବାମ ପାଦର ଆଙ୍ଗୁଠିଗୁଡ଼ିକ"]) expect(bigToeKept("Numb toes in left foot", l), l).toBe(true);
    expect(bigToeKept("Pain in my big toe", "मेरे पैर के अंगूठे में दर्द")).toBe(true); expect(bigToeKept("Pain in my big toe", "मेरे पैर की उंगली में दर्द")).toBe(false);
  });
  it("a word left in the first language makes the line no use", () => {
    expect(wholly("चक्कर after <A>", "en")).toBe(false); expect(wholly("Dizziness after <A>", "en")).toBe(true); expect(wholly("घुटने ব্যথা", "bn")).toBe(false);
    for (const [l, to] of [["হঠাৎ মাথা ঘোরা, rash।", "bn"], ["വലത് കാൽ", "ml"], ["ਖੱਬੇ ਪੈਰ", "pa"], ["पायऱ्यांवर छाती", "mr"], ["ବୁଢ଼ା ଆଙ୍ଗୁଠି", "od"]] as const) expect(wholly(l, to), l).toBe(true);
  });
});

it("knows which letters a line is in, so that the translator can be told", () => { expect(["Raw peanuts", "Rash after <A>", "घुटने में दर्द", "ঘাড়ে ব্যথা", "left knee में दर्द होता है"].map(lettersOf)).toEqual(["en", "en", "hi", "bn", "en"]); });
