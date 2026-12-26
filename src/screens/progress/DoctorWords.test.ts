import type { Language } from "@taal/cards";
import { afterEach, describe, expect, it, vi } from "vitest";
import { inLetters, numbersIn } from "@/doctor-turn";
import en from "../../../content/words/en.json";
import { LANGUAGES } from "../shell/languages";
import { fill, type Say, type WordKey } from "../shell/words";
import { there } from "../week/words";
import { askOwn, isMedicine, paperWords, sayIn, toSend } from "./DoctorWords";

const OTHERS = LANGUAGES.map((l) => l.id).filter((l) => l !== "en") as Exclude<Language, "en">[];
const english: Say = (key, blanks) => fill(en[key], blanks);
/** Every fixed word the page can show. A new one has to be here, and then in every language. */
const KEYS = [...Object.keys(en).filter((k) => /^(body\.|pain\.named\.|progress\.sugar\.(fasting|before_food|after_food)$|setup\.health\.[1346]$|setup\.more\.(heart|type_1_diabetes|type_2_diabetes|kidney|operation|agreed)$|setup\.medicines\.food\.(before|with|after)$)/.test(k)),
  "day.hours", "day.hours.whole", "progress.pressure", "progress.sugar", "progress.weight", "progress.weight.kept", ...["title", "made", "me", "told", "medicines", "doses", "readings", "drawn", "waiting", "allergy", "care", "sleep", "sleep.text", "pain", "moves", "moves.text", "nothing", "written", "machine"].map((k) => `doctor.${k}`)] as WordKey[];
const blanksIn = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("the page's own words", () => {
  it("are all there in every language, so no line can go missing", () => { expect(KEYS.every(there)).toBe(true); for (const l of OTHERS) expect(KEYS.filter((k) => !paperWords(l)[k]?.trim()), l).toEqual([]); });
  it("hold the same blanks and the same numbers as the English, in ordinary digits", () => {
    for (const l of OTHERS) for (const k of KEYS) { const t = paperWords(l)[k]!; expect(blanksIn(t), `${l} ${k}`).toEqual(blanksIn(en[k])); expect(numbersIn(t), `${l} ${k}`).toEqual(numbersIn(en[k])); expect(t, `${l} ${k}`).not.toMatch(/[०-९০-৯੦-੯૦-૯୦-୯௦-௯౦-౯೦-೯൦-൯]/); }
  });
  it("are in that language's letters", () => { for (const l of OTHERS) for (const k of KEYS) { const t = paperWords(l)[k]!.replace(/\{\w+\}/g, ""); expect(/[A-Za-z]/.test(t), `${l} ${k}: ${t}`).toBe(false); if (/\p{L}/u.test(t)) expect(inLetters(t, l), `${l} ${k}`).toBe(1); } });
  it("always say, in both languages, that a machine wrote them", () => { expect(paperWords("en")["doctor.machine"]).toMatch(/machine.*not checked by a person/); for (const l of OTHERS) expect(paperWords(l)["doctor.machine"]!.length).toBeGreaterThan(15); });
});
describe("a line in another language", () => {
  const blanks = { n: 11, time: "6 h 20" };
  it("shows the original when it is missing, or when any number would differ", () => {
    const was = english("doctor.sleep.text", blanks);
    expect(sayIn({}, english)("doctor.sleep.text", blanks)).toBe(was);
    for (const wrong of ["{n} of 15. {time}.", "{n}. {time}.", "14: {time}.", "14 {n} {n} {time}"]) expect(sayIn({ "doctor.sleep.text": wrong }, english)("doctor.sleep.text", blanks), wrong).toBe(was);
    expect(sayIn({ "doctor.sleep.text": "१४ में से {n}, औसत {time}" }, english)("doctor.sleep.text", blanks)).toBe("14 में से 11, औसत 6 h 20");
  });
  it("keeps every number in every line of every language", () => {
    const all = { day: "27 December 2026", name: "Asha", taken: 28, missed: 2, n: 11, time: "6 h 20", h: 6, m: "05", part: "knee", words: "Peanuts" };
    for (const l of OTHERS) { const say = sayIn(paperWords(l), english); for (const k of KEYS) { const line = say(k, all); expect(numbersIn(line), `${l} ${k}`).toEqual(numbersIn(english(k, all))); expect(line, `${l} ${k}`).not.toBe(english(k, all)); } }
  });
});
describe("the person's own words", () => {
  const names = ["Asha Rao", "Asha", "Telma 40", "Telma"];
  afterEach(() => { vi.unstubAllGlobals(); });
  const net = (answer: (lines: string[]) => Response, onLine = true) => { const f = vi.fn(async (_: string, o: RequestInit) => answer((JSON.parse(String(o.body)) as { lines: string[] }).lines)); vi.stubGlobal("fetch", f); vi.stubGlobal("navigator", { onLine }); return f; };

  it("go out without a name, a medicine, a number or a date", () => {
    const { sent, left } = toSend(["Rash after Crocin 650 mg on 12/11/2025", "Asha: dizzy with Telma 40, 3 times", "Peanuts", "Peanuts"], "ta", names);
    expect(sent.map((s) => s.hidden.line)).toEqual(["Rash after <A> <B> on <C>", "<A>: dizzy with <B>, <C> times", "Peanuts"]); expect(left).toBe(0);
    expect(JSON.stringify(sent.map((s) => s.hidden.line))).not.toMatch(/\d|crocin|asha|telma/i); expect(isMedicine("Glycomet") || isMedicine("metformin")).toBe(true);
  });
  it("stay here when they are in that language already, or are only a medicine", () => { expect(toSend(["மூட்டு வலி", "Penicillin"], "ta", names)).toEqual({ sent: [], left: 0 }); });
  it("count as left when they can't be sent safely", () => { expect(toSend(["sugar <70 at night"], "ta", names)).toEqual({ sent: [], left: 1 }); });
  it("come back whole, and a line that lost something stays as it was written", async () => {
    net((lines) => Response.json({ lines: lines.map((l) => (l === "Peanuts" ? "வேர்க்கடலை" : l.startsWith("Rash") ? "அரிப்பு <A>" : "<A> வாரம் வலி")) }));
    expect(await askOwn(["Peanuts", "Rash after Crocin 650 mg", "Numb for 3 weeks"], "ta", names)).toEqual({ is: "done", words: { Peanuts: "வேர்க்கடலை", "Numb for 3 weeks": "3 வாரம் வலி" }, left: 1 });
  });
  it("say why when nothing came back, and ask nobody when there is nothing to send", async () => {
    const quiet = net(() => Response.json({ lines: [] })); expect(await askOwn(["Penicillin"], "ta", names)).toEqual({ is: "done", words: {}, left: 0 }); expect(quiet).not.toHaveBeenCalled();
    net(() => Response.json({ error: "x", resting: "all" }, { status: 503 })); expect(await askOwn(["Peanuts"], "ta", names)).toEqual({ is: "resting" });
    net(() => Response.json({ error: "x" }, { status: 500 })); expect(await askOwn(["Peanuts"], "ta", names)).toEqual({ is: "lost" });
    const none = net(() => Response.json({}), false); expect(await askOwn(["Peanuts"], "ta", names)).toEqual({ is: "offline" }); expect(none).not.toHaveBeenCalled();
    net(() => Response.json({ lines: "no" })); expect(await askOwn(["Peanuts"], "ta", names)).toEqual({ is: "lost" });
  });
});
