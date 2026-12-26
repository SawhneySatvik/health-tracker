import type { Language } from "@taal/cards";
import { describe, expect, it } from "vitest";
import { DATA } from "@taal/store";
import { sameName } from "./medicines.ts";
import { resolve } from "./resolve.ts";
import type { Asked, Draft, Lines, Thing } from "./shape.ts";

const medicines = [["Glycomet 500", "metformin"], ["Telma 40", "telmisartan"], ["Thyronorm", "levothyroxine"]].map(([name, ingredient]) => ({ name, ingredient, times: ["08:30"], food: "any" as const, active: true }));
const thing = (kind: Thing["kind"], what: string, amount = "", time = "", how: Thing["how"] = "done"): Thing => ({ kind, what, amount, time, how });
const read = (words: string, language: Language, things: Thing[], more: Partial<Asked> = {}) => resolve(things, { words, language, now: new Date("2026-12-26T21:30:00+05:30"), zone: "Asia/Kolkata", medicines, ...more }) as Lines;
const short = (d: Draft) => (d.kind === "meal" ? `${d.data.items[0].dish}=${d.data.items[0].how_much}${d.sure === "guess" ? "?" : ""}` : `${d.kind}=${Object.values(d.data).join("/")}`);
const all = (r: Lines) => r.lines.map(short);

describe("turning marks into lines", () => {
  it("reads the sentence this was built for", () => {
    const r = read("do roti, dal, aadha katori chawal, aur kal raat 6 ghante soya", "hi", [thing("meal", "roti", "do"), thing("meal", "dal"), thing("meal", "chawal", "aadha katori"), thing("sleep", "soya", "6 ghante", "kal raat")]);
    expect(all(r)).toEqual(["roti=2 piece", "dal=1 katori?", "rice=0.5 katori", "sleep=6"]);
    expect(r.lines.map((l) => l.piece)).toEqual(["do roti", "dal", "aadha katori chawal", "kal raat 6 ghante soya".slice(9)]);
    for (const l of r.lines) expect(DATA[l.kind].safeParse(l.data).success).toBe(true);
    expect(r.lines[0].data).toMatchObject({ items: [{ grams: [65, 95], kcal: [170, 240] }] });
  });
  it("drops words that aren't in the sentence", () => { expect(all(read("had 2 rotis", "en", [thing("meal", "rotis", "2"), thing("meal", "dal", "1 katori"), thing("water", "water", "2 glasses"), thing("sleep", "slept", "8 hours")]))).toEqual(["roti=2 piece"]); });
  it("never takes an amount that isn't next to the food", () => {
    expect(all(read("bus 45 was late so I just had maggi", "en", [thing("meal", "maggi", "45")]))).toEqual(["instant_noodles=1 packet?"]);
    expect(all(read("2 rotis, dal", "en", [thing("meal", "rotis", "2"), thing("meal", "dal", "2")]))).toEqual(["roti=2 piece", "dal=1 katori?"]);
    expect(all(read("ate dosa at 9 am", "en", [thing("meal", "dosa", "9")]))).toEqual(["dosa=1 dosa?"]);
  });
  it("finds the amount when the model leaves it out", () => expect(all(read("idli 3 khayi, do katori dal", "hi", [thing("meal", "idli"), thing("meal", "dal")]))).toEqual(["idli=3 piece", "dal=2 katori"]));
  it("stops plans, other people and food not eaten, even when the model says done", () => {
    expect(read("tomorrow I'll have poha for breakfast", "en", [thing("meal", "poha")]).lines).toEqual([]);
    expect(all(read("my son ate 4 parathas, I only had one", "en", [thing("meal", "parathas", "4"), thing("meal", "parathas", "one")]))).toEqual(["paratha=1 piece"]);
    expect(all(read("no roti today, just rice", "en", [thing("meal", "roti"), thing("meal", "rice")]))).toEqual(["rice=1 katori?"]);
    expect(all(read("no roti today just rice", "en", [thing("meal", "roti"), thing("meal", "rice")]))).toEqual(["rice=1 katori?"]);
    expect(read("how many calories in 2 rotis?", "en", [thing("meal", "rotis", "2")]).lines).toEqual([]);
  });
  it("still knows the eater at someone else's place", () => expect(all(read("aunty ke yahan do cup chai pi", "hi", [thing("meal", "chai", "do cup")]))).toEqual(["chai=2 cup"]));
  it("keeps the name of a dish it doesn't know, with no numbers", () => {
    const r = read("ate 2 pieces of banana bread and avocado toast", "en", [thing("meal", "banana bread", "2 pieces"), thing("meal", "avocado toast")]);
    expect(r.lines.map((l) => l.data)).toMatchObject([{ items: [{ dish: "banana bread", how_much: "2 piece" }] }, { items: [{ dish: "avocado toast", how_much: "some" }] }]);
    for (const l of r.lines) if (l.kind === "meal") expect(Object.keys(l.data.items[0])).toEqual(["dish", "how_much"]);
  });
  it("cuts dal chawal into two dishes", () => expect(all(read("dal chawal khaya", "hi", [thing("meal", "dal chawal")]))).toEqual(["dal=1 katori?", "rice=1 katori?"]));
});
describe("medicines", () => {
  it("matches only the person's own list, across scripts", () => {
    expect(all(read("सुबह टेल्मा ली", "hi", [thing("medicine", "टेल्मा", "", "सुबह")]))).toEqual(["dose=Telma 40/true"]);
    expect(all(read("థైరోనార్మ్ వేసుకోలేదు", "te", [thing("medicine", "థైరోనార్మ్", "", "", "not_done")]))).toEqual(["dose=Thyronorm/false"]);
    const r = read("took crocin 650", "en", [thing("medicine", "crocin 650")]); expect(r.lines).toEqual([]); expect(r.ask?.about).toBe("medicine_new");
  });
  it("asks which one, and never picks", () => {
    const r = read("goli kha li", "hi", [thing("medicine", "goli")]);
    expect(r.lines).toEqual([]); expect(r.ask?.choices?.map((c) => c.words)).toEqual(["Glycomet 500", "Telma 40", "Thyronorm", "सभी"]);
  });
  it("takes the only one, as a guess", () => expect(read("goli kha li", "hi", [thing("medicine", "goli")], { medicines: [medicines[0]] }).lines[0]).toMatchObject({ data: { medicine: "Glycomet 500", taken: true }, sure: "guess" }));
  it("writes nothing when the words and the model disagree about taken", () => { const r = read("I didn't take my Telma", "en", [thing("medicine", "Telma")]); expect(r.lines).toEqual([]); expect(r.left).toEqual(["Telma"]); });
  it("leaves the time open to doubt when nobody said it", () => expect(read("took my Telma", "en", [thing("medicine", "Telma")]).lines[0].time).toBe("now"));
});
describe("readings", () => {
  it("reads pressure, said or typed", () => {
    expect(all(read("my pressure is 142/90, pulse 78", "en", [thing("pressure", "pressure", "142/90, pulse 78")]))).toEqual(["pressure=142/90/78"]);
    expect(all(read("bp one thirty by eighty five", "en", [thing("pressure", "bp", "one thirty by eighty five")]))).toEqual(["pressure=130/85"]);
    expect(read("bp 80/120", "en", [thing("pressure", "bp", "80/120")]).lines).toEqual([]);
  });
  it("never files someone else's reading as yours", () => {
    for (const [words, language, what, amount, kind] of [["mummy ka BP 150/90 aaya", "hi", "BP", "150/90", "pressure"], ["my father's sugar is 210", "en", "sugar", "210", "sugar"], ["మా నాన్నకి షుగర్ 210", "te", "షుగర్", "210", "sugar"], ["அம்மாவுக்கு BP 150/90", "ta", "BP", "150/90", "pressure"], ["my son's weight is 32 kg", "en", "weight", "32 kg", "weight"]] as const) {
      const r = read(words, language, [thing(kind, what, amount)]); expect(r.lines, words).toEqual([]); expect(r.ask, words).toBeUndefined();
    }
    expect(read("papa ka sugar 58 hai", "hi", [thing("sugar", "sugar", "58")])).toEqual({ danger: "low_sugar" });
  });
  it("doesn't count what you gave to someone else, and does count what they gave you", () => {
    const eaten = (words: string, language: Asked["language"], what: string, amount: string) => { const r = read(words, language, [thing("meal", what, amount)]); return r.lines.map((l) => l.kind === "meal" && l.data.items[0].how_much); };
    expect(eaten("I gave my daughter 2 idlis and ate 3 myself", "en", "idlis", "3")).toEqual(["3 piece"]);
    for (const [w, l, what, n] of [["I gave my daughter 2 idlis", "en", "idlis", "2"], ["maine beti ko do idli khilayi", "hi", "idli", "do"], ["मैंने बेटे को दो रोटी दी", "hi", "रोटी", "दो"], ["naan ponnukku rendu idli kuduthen", "ta", "idli", "rendu"]] as const) expect(eaten(w, l, what, n), w).toEqual([]);
    expect(eaten("my mother gave me 2 idlis", "en", "idlis", "2")).toEqual(["2 piece"]);
  });
  it("knows a medicine in every script, and never hears one in an everyday word", () => {
    for (const [heard, name] of [["टेल्मा", "telma"], ["டெல்மா", "telma"], ["టెల్మా", "telma"], ["টেলমা", "telma"], ["ಟೆಲ್ಮಾ", "telma"], ["ടെൽമ", "telma"], ["ਟੈਲਮਾ", "telma"], ["ଟେଲମା", "telma"], ["கிளைகோமெட்", "glycomet"], ["glicomet", "glycomet"], ["थायरोनॉर्म", "thyronorm"], ["লেভোথাইরক্সিন", "levothyroxine"], ["ക്രോസിൻ", "crocin"], ["எக்கோஸ்பிரின்", "ecosprin"]]) expect(sameName(heard, name), heard).toBe(true);
    for (const heard of ["দিলাম", "dilam", "दिलाया", "तेल"]) expect(sameName(heard, "telma"), heard).toBe(false);
    expect(read("মেয়েকে দুটো লুচি দিলাম", "bn", [thing("medicine", "দিলাম")]).lines).toEqual([]);
  });
  it("doesn't count what was bought, what is usual, or what was shared", () => {
    const both = (a: string, b: string, food: string) => [thing("meal", food, a), thing("meal", food, b)];
    expect(all(read("bought 6 bananas, ate one", "en", both("6", "one", "bananas")))).toEqual(["banana=1 piece"]);
    expect(all(read("I usually eat 3 rotis but today only had 1", "en", both("3", "1", "rotis")))).toEqual(["roti=1 piece"]);
    expect(all(read("50 ரூபாய்க்கு பஜ்ஜி வாங்கினேன்", "ta", [thing("meal", "பஜ்ஜி", "50")]))).toEqual([]);
    expect(all(read("there were 5 of us and we shared a pizza", "en", [thing("meal", "pizza", "5 of us")]))).toEqual(["pizza=1 slice?"]);
    expect(all(read("aaj 3 baar paani piya", "hi", [thing("water", "paani", "3 baar")]))).toEqual([]);
  });
  it("takes a sentence apart when too much of it was marked", () => {
    expect(all(read("table 4, two plain dosas and one coffee", "en", [thing("meal", "table 4, two plain dosas and one coffee", "two")]))).toEqual(["dosa=2 piece", "coffee=1 cup"]);
  });
  it("gives a drink the time of the meal it came with", () => {
    const at = (words: string) => read(words, "en", [thing("meal", "rajma"), thing("meal", "buttermilk", "a glass")]).lines.map((l) => l.time);
    expect(at("had rajma in the afternoon and drank a glass of buttermilk")).toEqual(["part", "part"]);
    expect(at("had rajma in the afternoon and now drank a glass of buttermilk")).toEqual(["part", "now"]);
  });
  it("asks when sugar was measured, and keeps the number", () => { const r = read("sugar 140", "en", [thing("sugar", "sugar", "140")]); expect(r.lines).toEqual([]); expect(r.ask?.choices?.flatMap((c) => c.lines.map(short))).toEqual(["sugar=140/fasting", "sugar=140/before_food", "sugar=140/after_food"]); });
  it("treats a reading under 70 as danger, whatever the check said", () => expect(read("checked sugar, 62", "en", [thing("sugar", "sugar", "62")])).toEqual({ danger: "low_sugar" }));
  it("doesn't take weight lost for weight", () => { expect(read("lost 22 kg", "en", [thing("weight", "lost", "22 kg")]).lines).toEqual([]); expect(all(read("I weigh 68 kilos now, was 70 last month", "en", [thing("weight", "weigh", "68 kilos", "now"), thing("weight", "weigh", "70", "last month")]))).toEqual(["weight=68"]); });
  it("reads a night from two clock times", () => { expect(all(read("raat saadhe das se subah paanch tak soya", "hi", [thing("sleep", "soya", "saadhe das se subah paanch tak", "raat")]))).toEqual(["sleep=6.5/22:30/05:00"]); expect(all(read("went to bed at midnight and woke up at 7", "en", [thing("sleep", "bed", "", "midnight")]))).toEqual(["sleep=7/00:00/07:00"]); });
  it("asks for minutes and hours instead of filling them in", () => { expect(read("went to the gym today", "en", [thing("workout", "gym", "", "today")]).ask).toMatchObject({ about: "minutes", rest: { name: "gym" } }); expect(read("ran 5 km", "en", [thing("workout", "ran", "5 km")]).ask?.about).toBe("minutes"); expect(read("slept badly", "en", [thing("sleep", "slept")]).ask?.about).toBe("sleep"); });
  it("takes only 'out of ten' as a number for pain", () => { expect(all(read("left knee hurts since 3 days, maybe 4 out of 10", "en", [thing("pain", "left knee", "4 out of 10", "since 3 days")]))).toEqual(["pain=knee/left/4"]); expect(all(read("back is sore since 3 days", "en", [thing("pain", "back", "3 days")]))).toEqual(["pain=lower_back"]); });
});
describe("the usual, and one question", () => {
  it("uses what they have most days, or asks", () => {
    const usual = { breakfast: [{ dish: "idli", how_much: "2 piece" }, { dish: "chai", how_much: "1 cup" }] };
    expect(all(read("breakfast same as usual", "en", [thing("usual", "same as usual", "", "breakfast")], { usual }))).toEqual(["idli=2 piece", "chai=1 cup"]);
    expect(read("the usual for lunch", "en", [thing("usual", "the usual", "", "lunch")], { usual }).ask).toMatchObject({ about: "usual", rest: { slot: "lunch" } });
  });
  it("asks one thing and says what it left", () => { const r = read("took my tablet, sugar 140, gym too", "en", [thing("sugar", "sugar", "140"), thing("medicine", "tablet"), thing("workout", "gym")]); expect(r.ask?.about).toBe("medicine"); expect(r.left).toEqual(["sugar, 140".replace(",", ""), "gym"]); });
});
