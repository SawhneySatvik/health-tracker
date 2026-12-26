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
