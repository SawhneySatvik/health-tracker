import { describe, expect, it } from "vitest";
import { lentWords } from "@/lend-turn.ts";
import { missing, numbersIn, sounds, type Expected } from "./said.ts";

const EN: Expected = { speaker: "Sunita Rao", person: "Meena", number: "4827", language: "en" }, HI: Expected = { speaker: "सुनीता", person: "मीना", number: "4827", language: "hi" };
const read = (e: Expected, spoken = e.number) => lentWords(e.language)!.yes.replace("{speaker}", e.speaker).replace("{person}", e.person).replace("{number}", spoken);

describe("the yes a speaker reads", () => {
  it.each([
    ["as it stands", read(EN)],
    ["with the number in words", read(EN, "four eight two seven")],
    ["with the number spaced out", read(EN, "4 8 2 7")],
    ["with names spelled another way", read({ ...EN, speaker: "Suneeta Row", person: "Mina" })],
    ["with names in the other script", read({ ...EN, speaker: "सुनीता राव", person: "मीना" })],
    ["with a name heard as two words", read({ ...EN, speaker: "Sunita Rao", person: "Mee na" })],
    ["with a few words lost", "my name is sunita rao and i am an adult i say yes taal may copy my voice to cheer meena 4827"],
  ])("is known in English %s", (_, text) => { expect(missing(text, EN)).toBeNull(); });
  it.each([
    ["as it stands", read(HI)],
    ["with the number in words", read(HI, "चार आठ दो सात")],
    ["with the number in Hindi digits", read(HI, "४८२७")],
    ["with the number in English words", read(HI, "four eight two seven")],
    ["in Latin letters for the names", read({ ...HI, speaker: "Sunita", person: "Meena" })],
  ])("is known in Hindi %s", (_, text) => { expect(missing(text, HI)).toBeNull(); });

  it.each([["none", ""], ["another", "4826"], ["a longer one", "48271"], ["one digit short", "482"], ["the right one after a wrong one", "4826, sorry, 4827"], ["the digits turned round", "7284"], ["the right one twice in one breath", "48274827"]])("is no yes with a wrong number: %s", (_, spoken) => {
    expect(missing(read(EN, spoken), EN)).toBe("number"); expect(missing(read(HI, spoken), HI)).toBe("number");
  });
  it.each([["the speaker", { speaker: "Ramesh Gupta" }], ["the person", { person: "Arjun" }], ["half the speaker's name", { speaker: "Sunita" }], ["a short name that is only near", { person: "Leena" }]])("is no yes with another name for %s", (_, other) => {
    expect(missing(read({ ...EN, ...other }), EN)).toBe("names");
  });
  it.each([
    ["it says no", read(EN).replace("I say yes", "I do not say yes")], ["it says don't, however the mark is written", read(EN).replace("I say yes", "I don’t say yes")],
    ["the adult is left out", read(EN).replace(", and I am an adult", "")], ["the voice is left out", read(EN).replace("my voice", "me")],
    ["there is no yes in it", read(EN).replace("I say yes: ", "").replace("may", "will")],
  ])("is no yes when %s", (_, text) => { expect(missing(text, EN)).toBe("yes"); });
  it("is no yes when it says no in Hindi, or in the other language", () => {
    expect(missing(read(HI).replace("हाँ है", "हाँ नहीं है"), HI)).toBe("yes"); expect(missing(`${read(HI)} never`, HI)).toBe("yes"); expect(missing(`${read(EN)} नहीं`, EN)).toBe("yes");
  });
  it("is quiet when nearly nothing was heard", () => { for (const none of ["", "  ", "hmm", "4827", "।"]) expect(missing(none, EN)).toBe("quiet"); });
  it("an age said as a number isn't mistaken for the number on the screen", () => { expect(missing(read(EN).replace("an adult", "18"), EN)).toBeNull(); });
});

describe("names and numbers", () => {
  it.each([["Meena", "मीना"], ["Satvik", "सात्विक"], ["Priya", "प्रिया"], ["Lakshmi", "लक्ष्मी"], ["Ramesh", "रमेश"], ["Anil", "अनिल"], ["Krishna", "कृष्ण"], ["Meena", "মীনা"], ["Kumar", "குமார்"]])("%s and %s are the same person", (a, b) => {
    expect(missing(`my name is ${b} adult yes voice 4827 for ${b}`, { ...EN, speaker: a, person: a }), `${sounds(a)} ${sounds(b)}`).toBeNull();
    expect(missing(`my name is ${a} adult yes voice 4827 for ${a}`, { ...EN, speaker: b, person: b }), `${sounds(a)} ${sounds(b)}`).toBeNull();
  });
  it("are read however they are written", () => {
    expect(numbersIn("My number is 4 8 2 7.")).toEqual(["4827"]); expect(numbersIn("18 and four-eight-two-seven")).toEqual(["18", "4827"]);
    expect(numbersIn("मेरा नंबर है चार, आठ, दो, सात।")).toEqual(["4827"]); expect(numbersIn("no number")).toEqual([]);
  });
});
