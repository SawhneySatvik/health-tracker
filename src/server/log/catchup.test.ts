import { describe, expect, it } from "vitest";
import type { Language } from "@taal/cards";
import { cutDays, forDay } from "./catchup.ts";

/** Sunday morning. Friday is the 25th, the last Sunday the 20th. */
const NOW = new Date("2026-12-27T10:00:00+05:30"), ZONE = "Asia/Kolkata";
const cut = (words: string, language: Language = "en", now = NOW) => cutDays(words, { language, now, zone: ZONE });
/** Each day, and what is told about it, without the word for the day itself. */
const days = (words: string, language: Language = "en") => Object.fromEntries(cut(words, language).days.map((d) => [d.day.slice(8), d.words]));
const unclear = (words: string, language: Language = "en") => cut(words, language).unclear.map((u) => [u.why, u.words]);

describe("which day it was", () => {
  it("cuts the example at its days", () => {
    expect(days("On Friday I walked, yesterday I slept badly, today I ate two rotis")).toEqual({ 25: "yesterday I walked", 26: "yesterday I slept badly", 27: "today I ate two rotis" });
    expect(cut("On Friday I walked, yesterday I slept badly, today I ate two rotis").unclear).toEqual([]);
  });
  it("lets a day hold until the next one is named", () => {
    expect(days("On Friday, I walked for thirty minutes. I ate two rotis for dinner. Yesterday I slept five hours and had poha for breakfast.")).toEqual({ 25: "yesterday I walked for thirty minutes. yesterday I ate two rotis for dinner", 26: "Yesterday I slept five hours. yesterday and had poha for breakfast" });
  });
  it("finds the days without any commas", () => { expect(days("on friday I walked thirty minutes yesterday I slept five hours and today I had two idlis")).toEqual({ 25: "yesterday I walked thirty minutes", 26: "yesterday I slept five hours", 27: "today I had two idlis" }); });
  it("finds a day that is said at the end", () => {
    expect(days("I walked for 30 minutes on Friday and slept 5 hours yesterday")).toEqual({ 25: "I walked for 30 minutes yesterday", 26: "and slept 5 hours yesterday" });
    expect(days("I walked for 30 minutes, that was on Friday. Today I had two idlis.")).toEqual({ 25: "yesterday I walked for 30 minutes", 27: "Today I had two idlis" });
  });
  it("knows two days ago, the day before yesterday, a date, last Friday, and last night", () => {
    expect(days("Two days ago I walked 30 minutes")).toEqual({ 25: "yesterday I walked 30 minutes" }); expect(days("I walked 30 minutes 3 days ago")).toEqual({ 24: "I walked 30 minutes yesterday" });
    expect(days("The day before yesterday I walked")).toEqual({ 25: "yesterday I walked" }); expect(days("On the 24th I walked. On 23 December I had dosa.")).toEqual({ 24: "yesterday I walked", 23: "yesterday I had dosa" });
    expect(days("Last Friday I walked")).toEqual({ 25: "yesterday I walked" }); expect(days("Last night I slept six hours")).toEqual({ 26: "Last night I slept six hours" }); expect(days("Friday night I had two rotis")).toEqual({ 25: "yesterday night I had two rotis" });
    expect(days("This morning I had two idlis")).toEqual({ 27: "This morning I had two idlis" });
  });
  it("keeps the time of day beside the day when a comma stands between", () => { expect(days("On Friday night, I had two rotis")).toEqual({ 25: "yesterday night I had two rotis" }); });
  it("counts from the day before", () => { expect(days("On Thursday I walked 30 minutes. The next day I slept 5 hours.")).toEqual({ 24: "yesterday I walked 30 minutes", 25: "yesterday I slept 5 hours" }); });
  it("reads Hindi, in either script, and mixed", () => {
    expect(days("शुक्रवार को मैं तीस मिनट चला, कल मैं पाँच घंटे सोया, आज दो इडली खाई", "hi")).toEqual({ 25: "yesterday मैं तीस मिनट चला", 26: "कल मैं पाँच घंटे सोया", 27: "आज दो इडली खाई" });
    expect(days("परसों 30 मिनट walk की। कल रात पाँच घंटे सोया।", "hi")).toEqual({ 25: "yesterday 30 मिनट walk की", 26: "कल रात पाँच घंटे सोया" });
    expect(days("Shukravar ko main tees minute chala aur kal do roti khayi", "hi")).toEqual({ 25: "yesterday main tees minute chala", 26: "kal do roti khayi" });
    expect(days("दो दिन पहले मैंने दो रोटी खाई", "hi")).toEqual({ 25: "yesterday मैंने दो रोटी खाई" }); expect(days("पिछले शुक्रवार को 30 मिनट चला", "hi")).toEqual({ 25: "yesterday 30 मिनट चला" });
  });
  it("knows the weekdays in the other languages", () => {
    for (const [l, w] of [["bn", "শুক্রবারে আমি হাঁটলাম"], ["ta", "வெள்ளிக்கிழமை நான் நடந்தேன்"], ["te", "శుక్రవారం నేను నడిచాను"], ["mr", "शुक्रवारी मी चाललो"], ["gu", "શુક્રવારે હું ચાલ્યો"], ["kn", "ಶುಕ್ರವಾರ ನಾನು ನಡೆದೆ"], ["ml", "വെള്ളിയാഴ്ച ഞാൻ നടന്നു"], ["pa", "ਸ਼ੁੱਕਰਵਾਰ ਨੂੰ ਮੈਂ ਤੁਰਿਆ"], ["od", "ଶୁକ୍ରବାର ମୁଁ ଚାଲିଲି"]] as [Language, string][]) { const c = cut(w, l); expect(c.days.map((d) => d.day), l).toEqual(["2026-12-25"]); expect(c.days[0].words.startsWith("yesterday "), `${l} ${c.days[0].words}`).toBe(true); }
  });
  it("leaves a meal whole, so that rice after a comma is still dinner", () => {
    expect(days("On Friday for dinner I had two rotis, dal and rice. My sugar was 110 fasting, weight 71 kilos")).toEqual({ 25: "yesterday for dinner I had two rotis, dal and rice. yesterday My sugar was 110 fasting. yesterday weight 71 kilos" });
  });
  it("keeps a question a question", () => { expect(days("On Friday I walked 30 minutes. Yesterday was it okay to eat rice? Today I had dal")[26]).toBe("Yesterday was it okay to eat rice?"); });
  it("knows that yesterday's dal can be eaten today", () => { expect(days("Today I had yesterday's dal")).toEqual({ 27: "Today I had yesterday's dal" }); expect(days("आज मैंने कल की दाल खाई", "hi")).toEqual({ 27: "आज मैंने कल की दाल खाई" }); });
  it("lets every day give way to a day with a name", () => { expect(days("On Friday I took my daily walk of 30 minutes")).toEqual({ 25: "yesterday I took my daily walk of 30 minutes" }); });
  it("doesn't choose a side when a day stands between two things", () => { expect(cut("On Friday I walked 30 minutes. I had two idlis yesterday I slept five hours")).toMatchObject({ days: [{ day: "2026-12-25" }], unclear: [{ why: "two_days", maybe: ["2026-12-25", "2026-12-26"] }] }); });
  it("keeps a time with what it is about when a comma stands between", () => {
    // Word for word what the service wrote down. The dinner became a lunch.
    expect(days("On Thursday, I walked for 40 minutes in the evening, and for dinner, I had 2 rotis and a bowl of dal. I slept badly that night, only 5 hours.")).toEqual({ 24: "yesterday I walked for 40 minutes in the evening. yesterday for dinner I had 2 rotis and a bowl of dal. yesterday I slept badly that night, only 5 hours" });
    expect(days("On Friday, I did not go for a walk at all. In the morning, my blood pressure was 132/84. For lunch, I had one plate of rice and sambar.")).toEqual({ 25: "yesterday I did not go for a walk at all. yesterday In the morning my blood pressure was 132/84. yesterday For lunch I had one plate of rice and sambar" });
    expect(days("On Friday for dinner, I had two rotis. At 8 pm, I walked 30 minutes")).toEqual({ 25: "yesterday for dinner I had two rotis. yesterday At 8 pm I walked 30 minutes" }); expect(days("For dinner on Friday, I had two rotis")).toEqual({ 25: "yesterday For dinner I had two rotis" });
    // The sentence ends here, so the time belongs to what came before it.
    expect(days("On Friday I had two rotis, for dinner. I walked 30 minutes")).toEqual({ 25: "yesterday I had two rotis for dinner. yesterday I walked 30 minutes" });
    expect(days("शुक्रवार को रात के खाने में, मैंने दो रोटी खाई", "hi")[25]).toMatch(/^yesterday रात के खाने में मैंने दो रोटी खाई$/);
  });
  it("gives every sentence by itself too, with the dishes that belong to it", () => { expect(cut("On Friday for dinner I had two rotis, dal and rice. I walked 30 minutes.").days[0].pieces).toEqual([{ words: "yesterday for dinner I had two rotis, dal and rice", told: "On Friday for dinner I had two rotis, dal and rice" }, { words: "yesterday I walked 30 minutes", told: "I walked 30 minutes" }]); });
  it("turns at 4 am, like everything else", () => { expect(cut("yesterday I walked", "en", new Date("2026-12-27T02:30:00+05:30")).days[0].day).toBe("2026-12-25"); });
});

describe("a day that isn't clear", () => {
  it("is asked about, never guessed", () => {
    expect(unclear("I walked for 30 minutes")).toEqual([["no_day", "I walked for 30 minutes"]]);
    expect(cut("On Sunday I walked").unclear).toEqual([{ why: "which_week", words: "On Sunday I walked", maybe: ["2026-12-27", "2026-12-20"] }]); expect(cut("On Sunday I walked").days).toEqual([]);
    expect(cut("Friday and Saturday I walked for 30 minutes").unclear).toMatchObject([{ why: "two_days", maybe: ["2026-12-25", "2026-12-26"] }]); expect(cut("Friday and Saturday I walked for 30 minutes").days).toEqual([]);
    expect(cut("I walked on Friday slept badly yesterday").unclear).toMatchObject([{ why: "two_days" }]);
    for (const [w, why] of [["Every day I walked for 30 minutes", "every"], ["Last week I walked", "too_old"], ["20 days ago I walked", "too_old"], ["On the 2nd I walked", "too_old"], ["Since Friday I walked", "range"], ["The other day I walked", "some"], ["A few days ago I walked", "some"]]) { expect(unclear(w).map((x) => x[0]), w).toEqual([why]); expect(cut(w).days, w).toEqual([]); }
    expect(unclear("शुक्रवार से मैं चल रहा हूँ", "hi").map((x) => x[0])).toEqual(["range"]); expect(unclear("रोज़ 30 मिनट चला", "hi").map((x) => x[0])).toEqual(["every"]);
  });
  it("holds for what is told after it, until a clear day comes", () => { expect(cut("Last week I walked 30 minutes. I had two dosas. Yesterday I slept five hours.")).toMatchObject({ unclear: [{ why: "too_old", words: "Last week I walked 30 minutes. I had two dosas" }], days: [{ day: "2026-12-26" }] }); });
  it("is not a day to come", () => { expect(cut("Next Friday I will walk. Tomorrow I will rest.")).toEqual({ days: [], unclear: [], left: ["Next Friday I will walk", "Tomorrow I will rest"] }); });
  it("loses nothing: every word is somewhere", () => {
    for (const w of ["Hello, so on Friday I walked and on Sunday I ran and I ate poha, then yesterday nothing much", "um I walked, Friday, slept 5 hours yesterday"]) { const c = cut(w), all = [...c.days, ...c.unclear].map((x) => x.words).concat(c.left).join(" "); for (const x of ["walked", "ran", "poha", "nothing"].filter((x) => w.includes(x))) expect(all, `${w}: ${x}`).toContain(x); }
  });
});
describe("once the person has said which day", () => {
  it("reads the words for that day, whatever day they named", () => {
    const at = (words: string, day: string) => forDay(words, day, { language: "en", now: NOW, zone: ZONE });
    expect(at("On Sunday I walked", "2026-12-20").words).toBe("yesterday I walked"); expect(at("I had two rotis. I slept 5 hours", "2026-12-25").words).toBe("yesterday I had two rotis. yesterday I slept 5 hours"); expect(at("On Sunday I walked", "2026-12-27").words).toBe("today I walked");
    // As if told late on the day after, so that "yesterday" is that day. Today and yesterday are read as of now.
    expect(at("I walked", "2026-12-25").now.toISOString()).toBe("2026-12-26T17:30:00.000Z"); expect(at("I walked", "2026-12-26").now).toEqual(NOW); expect(at("I walked", "2026-12-27").now).toEqual(NOW);
  });
});
