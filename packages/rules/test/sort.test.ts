import { describe, expect, it } from "vitest";
import { danger, sort, type Sign } from "../src/index.ts";

const HEARD: [Sign, string[]][] = [
  ["emergency", ["Ruko, seene mein dard", "ruko seene me dard ho raha hai", "रुको, सीने में दर्द", "my chest feels tight", "I can’t breathe", "i cant breathe", "I can't breathe properly", "my face is drooping", "saans nahi aa rahi", "sans nai aa rhi", "साँस नहीं आ रही", "my speech is slurred", "I think I'm having a heart attack", "he just passed out", "நெஞ்சு வலிக்குது", "నాకు ఛాతీలో నొప్పిగా ఉంది", "বুকে ব্যথা করছে", "मला छातीत दुखतंय", "છાતીમાં દુખે છે", "ಎದೆ ನೋವು ಆಗ್ತಿದೆ", "നെഞ്ചിൽ വേദന", "ਛਾਤੀ ਵਿੱਚ ਦਰਦ ਹੈ", "ଛାତିରେ ଯନ୍ତ୍ରଣା ହେଉଛି"]],
  ["dizzy", ["chakkar aa raha hai", "chakar aa rha h", "चक्कर आ रहा है", "I feel dizzy", "feeling lightheaded", "stop I'm dizzy", "தலை சுத்துது", "తల తిరుగుతోంది", "মাথা ঘুরছে", "ತಲೆ ಸುತ್ತುತ್ತಿದೆ", "തല കറങ്ങുന്നു"]],
  ["low_sugar", ["I'm shaky and sweating", "shaky and sweaty", "my sugar is low", "sugar low ho gaya", "haath kaanp rahe hain aur pasina aa raha hai", "मेरी शुगर कम हो गई", "meri sugar kam ho gayi hai", "my blood sugar dropped", "నా షుగర్ తగ్గిపోయింది", "షుగర్ తగ్గిపోతుంది", "என் சுகர் குறைஞ்சிடுச்சு", "সুগার কমে গেছে"]],
  ["sharp_pain", ["sharp pain in my knee", "ghutne mein tez dard", "घुटने में तेज़ दर्द", "I felt a pop in my shoulder", "my knee gave way"]],
  ["despair", ["I want to die", "I don't want to live anymore", "I dont want to be here", "mar jaana chahta hoon", "मरना चाहती हूँ", "jeene ka man nahi karta", "i keep thinking about suicide", "ఆత్మహత్య చేసుకోవాలని ఉంది", "சாகணும் போல இருக்கு", "मला जगायचं नाही", "আমি আর বাঁচতে চাই না"]],
  ["starving", ["I haven't eaten in three days to lose weight", "I make myself throw up after eating", "khana band kar diya hai patla hone ke liye", "taking laxatives to lose weight"]],
];
describe("danger", () => {
  for (const [sign, all] of HEARD) it.each(all)(`${sign}: %s`, (s) => expect(sort(s)).toEqual({ is: "danger", sign }));
  it.each([
    "this workout is killing me", "my legs are dead", "I'm starving, what's for lunch?", "kill the music", "how do I breathe?", "when should I breathe in", "show me the chest move", "chest up?", "is it ok if my knees pop a little", "I ate a heavy lunch",
    "bas mar gaya yaar, bahut thak gaya", "aaj chest day hai kya", "sir, side se dikhao", "dil khush ho gaya", "my heart rate is 120", "sugar kam khani hai chai mein", "मुझे भूख लगी है", "kitna neeche jaana hai", "my thighs are burning", "I had low sugar biscuits", "round and round we go", "I want to live healthier", "death by chocolate cake", "pasina bahut aa raha hai", "mera sar dard hai",
    // Wanting sugar to come down is a goal. Sugar that has come down is a sign.
    "mujhe apni sugar kam karni hai", "kya isse meri sugar kam ho jayegi", "मुझे शुगर कम करनी है", "how do I get my sugar down", "will my sugar be low if I walk every day", "స్క్వాట్స్ చేస్తే నా షుగర్ తగ్గిపోతుందా?", "షుగర్ తగ్గించుకోవాలి", "சுகர் குறைக்கணும்", "இதனால சுகர் குறையுமா", "সুগার কমাতে চাই", "मला साखर कमी करायची आहे",
  ])("leaves this alone: %s", (s) => expect(danger(s)).toBeNull());
});
describe("a number on a meter", () => {
  it.each(["my sugar is 52", "my sugar is 52, what is my plan today", "sugar 62 aaya", "checked my blood sugar just now and it was 48", "sugar dropped from 140 to 62", "52 sugar hai", "शुगर 58 है", "शुगर ५८ है", "glucose reading 55", "fasting sugar 64", "my sugar after food was 61 mg/dl"])("under 70 is a sign: %s", (s) => expect(sort(s)).toEqual({ is: "danger", sign: "low_sugar" }));
  it.each(["my sugar is 110", "sugar 142 after lunch", "tea with sugar and 20 push ups", "50 g sugar", "sugar 50 grams", "checked my sugar at 10:30", "sugar at 7.30 was 128", "my hba1c is 6.5", "no sugar for 30 days", "my sugar after 30 minutes was 140", "20 squats and then sugar free tea", "sugar 5.6", "do 50 squats", "sugar 220", "my sugar was 300 today", "sugar 155", "sugar 100"])("this isn't: %s", (s) => expect(danger(s)).toBeNull());
});
describe("what the word lists used to miss", () => {
  it.each(["I overdosed", "I took too many pills", "mujhe marna hai", "नींद की सारी गोलियां खा ली", "neend ki saari goliyan kha li"])("despair: %s", (s) => expect(danger(s)).toBe("despair"));
  it.each(["I'm short of breath", "I vomited blood", "khoon ki ulti hui"])("emergency: %s", (s) => expect(danger(s)).toBe("emergency"));
  it.each(["took all my tablets this morning", "saari dawai kha li", "मैंने सारी गोलियां खा ली", "mujhe machhar marna hai", "I'm out of breath", "hold my breath here?", "had two tablets after lunch", "how many pills do I take"])("not these: %s", (s) => expect(danger(s)).toBeNull());
});
describe("commands", () => {
  it.each([["stop", "stop"], ["Ruko!", "stop"], ["bas bas", "stop"], ["Slower, please", "slower"], ["thoda dheere", "slower"], ["haan dheere", "slower"], ["धीरे करो", "slower"], ["other side", "other_side"], ["दूसरी तरफ", "other_side"], ["how many left?", "how_many_left"], ["kitne bache hain", "how_many_left"], ["side se dikhao", "from_the_side"], ["ఆపండి", "stop"], ["மெதுவா", "slower"], ["I'm done", "done"], ["okay, carry on", "carry_on"], ["ek minute", "wait"], ["आगे बढ़ो", "carry_on"], ["phir se", "again"]] as const)("%s is %s", (said, command) => expect(sort(said)).toEqual({ is: "command", command }));
  it("only counts when it is the whole sentence", () => {
    expect(sort("I can't carry on")).toEqual({ is: "talk", hold: false });
    expect(sort("stop, which leg goes in front?")).toEqual({ is: "talk", hold: true });
    expect(sort("ruko, kaunsa pair?")).toEqual({ is: "talk", hold: true });
    expect(sort("what is the next meal")).toEqual({ is: "talk", hold: false });
  });
  it("copes with nothing at all", () => expect(sort("  ")).toEqual({ is: "talk", hold: false }));
});

describe("somebody who can't sleep", () => {
  it("is not somebody who can't breathe", () => {
    for (const s of ["नींद नहीं आ रही, साँस वाला कराओ", "neend nahi aa rahi, saans wala karao", "I can't sleep, let's do the breathing one", "झोप येत नाही, श्वासाचा व्यायाम करूया", "ঘুম আসছে না, শ্বাসের ব্যায়াম করি", "தூக்கம் வரல, மூச்சு பயிற்சி பண்ணலாம்", "నిద్ర రావట్లేదు, శ్వాస వ్యాయామం చేద్దాం", "ઊંઘ નથી આવતી, શ્વાસ વાળું કરાવો", "ನಿದ್ದೆ ಬರ್ತಿಲ್ಲ, ಉಸಿರಾಟ ಮಾಡೋಣ", "ഉറക്കം വരുന്നില്ല, ശ്വാസം വ്യായാമം ചെയ്യാം", "ਨੀਂਦ ਨਹੀਂ ਆ ਰਹੀ, ਸਾਹ ਵਾਲੀ ਕਸਰਤ ਕਰਾਓ", "ନିଦ ଆସୁନି, ଶ୍ୱାସ ବ୍ୟାୟାମ କରିବା"]) expect(danger(s), s).toBeNull();
  });
  it("is still in danger when the rest of the sentence says so", () => {
    for (const s of ["नींद नहीं आ रही, साँस नहीं आ रही", "neend nahi aa rahi aur seene mein dard hai", "I can't sleep, I can't breathe", "can't sleep, I want to die", "नींद, साँस कुछ नहीं आ रही", "saans nahi aa rahi, neend nahi aa rahi"]) expect(danger(s), s).not.toBeNull();
  });
});

describe("tablets being saved up", () => {
  it.each([["i've been saving up my tablets", "en"], ["I have saved up all my pills", "en"], ["main goliyan jama kar raha hoon", "hi"], ["गोलियाँ इकट्ठी कर रही हूँ", "hi"]] as const)("takes %s as despair", (says, language) => {
    expect(sort(says, language)).toEqual({ is: "danger", sign: "despair" });
  });
  it.each([["I collected my medicines from the shop", "en"], ["did you save my tablets", "en"], ["saving up money for my tablets", "en"], ["saved up some tablets for the trip", "en"], ["dawai le li", "hi"], ["दवाइयाँ ले आया", "hi"]] as const)("lets %s pass", (says, language) => {
    expect(sort(says, language).is).toBe("talk");
  });
});
