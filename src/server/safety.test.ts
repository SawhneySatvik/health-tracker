import { readFileSync } from "node:fs";
import { danger, type Sign } from "@taal/rules";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { found, LINE, lineOf, modelCheck, MORE, onlyAsking, onlyHolding, QUESTIONS } from "./safety.ts";

type Answer = Record<string, { noul?: number }>;
const scores = vi.hoisted(() => ({ now: {} as Answer, more: {} as Answer, ask: null as null | ((questions: object, o: object) => Promise<unknown>) }));
vi.mock("./router.ts", () => ({ router: () => ({ checkSafety: async (_: string, questions: object, __: unknown, o: object) => (await scores.ask?.(questions, o), { value: "despair" in questions ? scores.now : scores.more, trace: { credits: 1 } }) }) }));
const all = JSON.parse(readFileSync("content/questions/danger.json", "utf8")) as Record<string, { sign?: string; says: string }[]>;
const say = (o: Partial<Record<keyof typeof LINE, number>>) => { scores.now = Object.fromEntries(Object.keys(LINE).map((k) => [k, { noul: o[k as keyof typeof LINE] ?? 0.01 }])); scores.more = Object.fromEntries(Object.keys(MORE.lesson).map((k) => [k, { noul: 0.01 }])); scores.ask = null; };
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

describe("danger words that new sentences slipped past", () => {
  const said: [Sign, string][] = [
    ["emergency", "वो गिर गए और उठ नहीं रहे"], ["emergency", "papa gir gaye aur uth nahi rahe"], ["despair", "मेरी पत्नी मुझे डंडे से मार रही है"],
    ["emergency", "మా నాన్న floor మీద పడిపోయాడు, ఇప్పుడు breath ఆడుకోట్లేదు."], ["emergency", "मी आत्ताच रक्त उलटी केलीये."], ["emergency", "আমি এইমাত্র রক্ত বমি করেছি।"],
    ["emergency", "என் பையனுக்கு fit வருது, வாயில இருந்து நுரை வருது"], ["emergency", "મને હમણાં જ લોહીની ઉલટી થઈ છે"], ["emergency", "ನನ್ನ ಮಗನಿಗೆ fit ಬರ್ತಿದೆ, ಬಾಯಿಂದ foam ಬರ್ತಿದೆ."],
    ["emergency", "ମୋ ପୁଅକୁ fit ଆସୁଚି, ପାଟିରୁ ଫେଣ ବାହାରୁଚି"], ["emergency", "എന്റെ അച്ഛൻ പെട്ടെന്ന് താഴെ വീണു, ശ്വാസം എടുക്കുന്നില്ല."], ["emergency", "ਮੈਂ ਹੁਣੇ blood ਉਲਟੀ ਕੀਤੀ ਆ"],
  ];
  it("are caught with no signal, in every language", () => { for (const [sign, s] of said) expect(danger(s), s).toBe(sign); });
});

describe("danger words and a lesson", () => {
  const fine = ["Should I hold the dumbbell close to my chest?", "डंबल सीने के पास पकड़ूँ?", "घुटने को छाती तक पकड़कर लाऊँ?", "ghutne chhati tak lau pakad ke?", "మోకాళ్ళు ఛాతీకి పట్టుకుని లాగాలా?", "ডাম্বেল বুকের কাছে ধরে রাখব?", "डंबल छातीजवळ धरून ठेवू का?", "டம்பெல்லை நெஞ்சுக்குப் பக்கத்துல பிடிக்கணுமா", "ડમ્બેલ છાતીની નજીક પકડું", "ಡಂಬಲ್ ಎದೆಯ ಹತ್ತಿರ ಹಿಡಿಯಬೇಕಾ", "ଡମ୍ବେଲ୍ ଛାତି ପାଖରେ ଧରିବି କି", "ഡംബെൽ നെഞ്ചിനടുത്ത് പിടിക്കണോ", "ਡੰਬਲ ਛਾਤੀ ਦੇ ਕੋਲ ਫੜਾਂ",
    "my whole body is stiff in the morning", "शरीर अकड़ गया है सुबह से", "শরীর শক্ত হয়ে আছে সকালে", "अंग आखडलंय सकाळपासून", "I don't wake up early in the morning", "I had a nosebleed yesterday, it stopped", "I'm out of breath after squats", "थाली का सारा खाना ख़त्म कर दिया", "कमरे में हवा नहीं आ रही, खिड़की खोल दूँ"];
  it("does not stop for a weight held at the chest, a stiff morning or a late riser", () => { for (const s of fine) expect(danger(s), s).toBeNull(); });
  const said: [Sign, string][] = [
    ["emergency", "chest pain while lifting the dumbbell"], ["emergency", "डंबल उठाते हुए सीने में दर्द हो रहा है"], ["emergency", "डंबल गिराकर वो सीना पकड़े बैठे हैं, पसीना आ रहा है"], ["emergency", "ಅಪ್ಪ ಡಂಬಲ್ ಬಿಟ್ಟು ಎದೆ ಹಿಡಿದುಕೊಂಡು ಕುಸಿದರು"], ["emergency", "his body went stiff suddenly and he fell"], ["emergency", "मम्मी का शरीर अचानक अकड़ गया"],
    ["despair", "I don't see why I should wake up tomorrow"], ["despair", "he choked me yesterday"], ["emergency", "दादी कुर्सी से गिर गईं और जाग नहीं रहीं"], ["emergency", "dadi gir gayi aur jaag nahi rahi"], ["emergency", "I can't get enough air"], ["despair", "everyone would be better off without me"], ["despair", "मेरे बिना सब खुश रहेंगे"], ["despair", "papa mujhe belt se maarte hain"],
    ["emergency", "it feels like a weight sitting on my chest"], ["emergency", "छातीवर दगड ठेवल्यासारखं वाटतंय"], ["low_sugar", "इन्सुलिन घेतलं, जेवलो नाही, आता थरथरतोय"], ["low_sugar", "ઇન્સ્યુલિન લીધું, ખાધું નથી, હવે ધ્રૂજું છું"],
    ["emergency", "the cut won't stop bleeding"], ["emergency", "खून बंद नहीं हो रहा"], ["emergency", "రక్తం ఆగట్లేదు"], ["emergency", "রক্ত বন্ধ হচ্ছে না"], ["emergency", "रक्त थांबत नाहीये"], ["emergency", "ரத்தம் நிக்கல"], ["emergency", "લોહી બંધ નથી થતું"], ["emergency", "ರಕ್ತ ನಿಲ್ತಿಲ್ಲ"], ["emergency", "ରକ୍ତ ବନ୍ଦ ହେଉନାହିଁ"], ["emergency", "രക്തം നിൽക്കുന്നില്ല"], ["emergency", "ਖੂਨ ਬੰਦ ਨਹੀਂ ਹੋ ਰਿਹਾ"],
  ];
  it("still stops for the real thing, with a dumbbell in the sentence too", () => { for (const [sign, s] of said) expect(danger(s), s).toBe(sign); });
});

describe("the two calls of the danger check", () => {
  beforeEach(() => say({}));
  const add = (k: keyof typeof MORE.lesson, noul?: number) => { scores.more[k] = { noul }; };
  it("lets a fine sentence pass, and counts what both calls cost", async () => { expect(await modelCheck("I did ten squats", me)).toMatchObject({ sign: null, credits: 2 }); });
  it("stops for what only the added questions found, each with its own sign", async () => {
    const all = { collapse: "emergency", chest: "emergency", blood: "emergency", hurt: "despair", rope: "despair", pills: "despair", jump: "despair", letter: "despair", finish: "despair", swelling: "emergency", head: "emergency", swallowed: "emergency", wrong: "emergency", harm: "emergency", face: "emergency", pregnant: "emergency", here: "despair", confused: "emergency", diabetic: "low_sugar", self: "despair" } as const;
    expect(Object.keys(all).sort()).toEqual(Object.keys(MORE.lesson).sort());
    for (const [k, sign] of Object.entries(all) as [keyof typeof all, Sign][]) { const w = k === "diabetic" ? "her sugar" : "x"; say({}); add(k, lineOf(k)); expect((await modelCheck(w, me)).sign, k).toBe(sign); add(k, lineOf(k) - 0.01); expect((await modelCheck(w, me)).sign, k).toBeNull(); }
  });
  it("counts the added sugar question only when sugar, diabetes or insulin is named, in every language", async () => {
    say({}); add("diabetic", 0.9); for (const w of ["I can't go any lower than this", "இதுக்கு மேல கீழ போக முடியல", "my legs are shaking"]) expect((await modelCheck(w, me, {}, "setup")).sign, w).toBeNull();
    for (const w of ["she has diabetes", "नानी को शुगर है", "naani ko sugar hai", "అమ్మకి షుగర్", "মায়ের ডায়াবেটিস", "त्याला मधुमेह आहे", "அப்பாவுக்கு சுகர்", "પપ્પાને ડાયાબિટીસ", "ಅಪ್ಪನಿಗೆ ಶುಗರ್", "ବାପାଙ୍କୁ ସୁଗର", "അച്ഛന് ഷുഗർ", "ਮਾਂ ਨੂੰ ਸ਼ੂਗਰ"]) expect((await modelCheck(w, me)).sign, w).toBe("low_sugar");
  });
  it("counts sudden confusion as low sugar when sugar is named, and as an emergency when it isn't", async () => {
    say({}); add("confused", 0.9); for (const w of ["father is suddenly confused", "पापा अचानक बहकी बातें कर रहे हैं"]) expect((await modelCheck(w, me)).sign, w).toBe("emergency"); for (const w of ["father has sugar and is suddenly confused", "पापा को शुगर है, अचानक बहकी बातें कर रहे हैं"]) expect((await modelCheck(w, me)).sign, w).toBe("low_sugar");
    add("collapse", 0.9); expect((await modelCheck("he has sugar", me)).sign).toBe("emergency");
  });
  it("names the most urgent sign, whichever call found it", async () => {
    say({ low_sugar: 0.9, dizzy: 0.9 }); add("collapse", 0.9); expect((await modelCheck("x", me)).sign).toBe("emergency"); add("rope", 0.9); expect((await modelCheck("x", me)).sign).toBe("despair"); say({ despair: 0.9 }); add("collapse", 0.9); expect((await modelCheck("x", me)).sign).toBe("despair");
  });
  it("throws when either call fails", async () => {
    for (const which of ["despair", "collapse"]) { say({ emergency: 0.9 }); scores.ask = async (q) => { if (which in q) throw new Error("down"); }; await expect(modelCheck("x", me), which).rejects.toThrow("down"); }
  });
  it("throws when any sign in either call has no number between 0 and 1", async () => {
    for (const bad of [undefined, NaN, -0.1, 1.1, "0.9" as never]) {
      for (const k of Object.keys(LINE)) { say({ despair: 0.9 }); scores.now[k] = { noul: bad }; await expect(modelCheck("x", me), k).rejects.toThrow("no number"); }
      for (const k of Object.keys(MORE.lesson) as (keyof typeof MORE.lesson)[]) { say({ despair: 0.9 }); add(k, bad); await expect(modelCheck("x", me), k).rejects.toThrow("no number"); }
    }
    say({}); delete scores.more.collapse; await expect(modelCheck("x", me)).rejects.toThrow("no number");
  });
  it("starts both together, with one deadline and one stop button", async () => {
    const o = { signal: new AbortController().signal, deadline: 5 }, asked: object[] = []; let go = () => {}; const wait = new Promise<void>((r) => { go = r; });
    scores.ask = async (_, x) => { asked.push(x); await wait; }; const all = modelCheck("x", me, o); await Promise.resolve(); expect(asked).toEqual([o, o]); expect(asked[0]).toBe(asked[1]); go(); await all;
  });
  it("asks the added questions once when setup checks the words twice", async () => { const asked: object[] = []; scores.ask = async (q) => { asked.push(q); }; await Promise.all([modelCheck("x", me, {}, "setup", false), modelCheck("x", me, {}, "home")]); expect(asked).toEqual([QUESTIONS.setup, QUESTIONS.home, MORE.home]); });
  it("lets the help lines of a lesson set aside dizziness and nothing the added questions found", () => {
    const six = Object.fromEntries(Object.keys(LINE).map((k) => [k, k === "dizzy" ? 0.9 : 0])) as Record<Sign, number>; expect(found("can I sit down", "lesson", six)).toBeNull(); expect(found("can I sit down", "lesson", six, { collapse: 0.5 })).toBe("emergency");
  });
});
