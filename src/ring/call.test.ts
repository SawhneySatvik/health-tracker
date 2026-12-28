import { describe, expect, it } from "vitest";
import { danger, help } from "@taal/rules";
import { LANGUAGES } from "@/buddy/shapes.ts";
import words from "../../content/words/new/ring.json" with { type: "json" };
import { first, next, wantsNoCalls } from "./call.ts";

const STOP: Record<(typeof LANGUAGES)[number], string[]> = {
  en: ["Stop calling me.", "please don't call me again", "No more calls", "STOP", "I never want this", "do not ring me", "leave me alone"],
  hi: ["मुझे फ़ोन मत करो", "मुझे फोन मत कीजिए", "फ़ोन बंद करो", "कॉल नहीं चाहिए", "अब कभी नहीं", "mujhe phone mat karo", "band karo", "call mat karna"],
  bn: ["আমাকে আর ফোন কোরো না", "ফোন করবেন না", "বন্ধ করুন", "আমাকে কল করবেন না", "আর না"],
  ta: ["எனக்கு போன் பண்ணாதே", "போன் பண்ணாதீங்க", "இனிமே கூப்பிடாதீங்க", "நிறுத்துங்க", "போன் வேண்டாம்", "phone vendam"],
  te: ["నాకు ఫోన్ చేయవద్దు", "ఫోన్ చేయకండి", "ఆపండి", "ఫోన్ చెయ్యొద్దు", "ఇక వద్దు"],
  mr: ["मला फोन करू नको", "फोन करू नका", "बंद करा", "मला कॉल नको", "फोन थांबवा"],
  gu: ["મને ફોન ન કરો", "ફોન ના કરશો", "બંધ કરો", "મને કૉલ નહીં કરતા"],
  kn: ["ನನಗೆ ಫೋನ್ ಮಾಡಬೇಡಿ", "ಕರೆ ಮಾಡಬೇಡಿ", "ನಿಲ್ಲಿಸಿ", "ಫೋನ್ ಬೇಡ"],
  ml: ["എന്നെ വിളിക്കരുത്", "ഫോൺ ചെയ്യരുത്", "നിർത്തൂ", "ഇനി വേണ്ട", "വിളിക്കേണ്ട, വേണ്ട"],
  od: ["ମୋତେ ଫୋନ କରନ୍ତୁ ନାହିଁ", "ଫୋନ କର ନାହିଁ", "ବନ୍ଦ କରନ୍ତୁ", "ଆଉ ଫୋନ ନୁହେଁ"],
};
describe.each(LANGUAGES)("a call in %s", (l) => {
  const say = (k: keyof typeof words) => words[k][l];
  it("says first that it is a machine, and before it waits how to be rid of it", () => { const t = first(l); expect(t.say[0]).toBe(say("ring.c.hello")); expect(t.say.at(-1)).toContain("9"); expect(t.how).toBeNull(); });
  it("offers the very words that end it", () => { const asked = /[“"](.+?)[”"]/g, quoted = [...say("ring.c.ask").matchAll(asked)].map((m) => m[1]); expect(quoted.some(wantsNoCalls)).toBe(true); expect([...say("ring.rules").matchAll(asked)].map((m) => m[1]).some(wantsNoCalls)).toBe(true); });
  it("stops for good at every way of saying so, and at a 9", () => {
    for (const words of [...STOP[l], ...STOP.en, say("ring.say.stop")]) expect(next({ words }, l, 0), words).toEqual({ say: [say("ring.c.stop")], how: "stop" });
    expect(next({ key: "9" }, l, 0).how).toBe("stop"); expect(next({ key: "9", words: say("ring.say.yes") }, l, 1).how).toBe("stop");
  });
  it("hears yes, and not today, and doesn't take them for stop", () => {
    expect(next({ words: say("ring.say.yes") }, l, 0)).toEqual({ say: [say("ring.c.yes")], how: "talked" }); expect(next({ words: say("ring.say.not_today") }, l, 0)).toEqual({ say: [say("ring.c.not_today")], how: "not_today" });
  });
  it("puts a danger sign before everything, says the fixed words, and that it calls nobody", () => {
    const hurt = say("ring.say.hurt"); expect(danger(hurt), hurt).toBe("emergency");
    for (const words of [hurt, `${hurt}. ${say("ring.say.yes")}`, `${say("ring.say.stop")}. ${hurt}`]) expect(next({ words, key: "9" }, l, 0), words).toEqual({ say: [help("emergency", l, false, words).words, say("ring.c.machine")], how: "stop" });
    expect(help("emergency", l, false).words).toContain("112");
  });
  it("asks once more, then says goodbye", () => { for (const h of [{}, { words: "xqz" }, { words: "" }, { key: "3" }]) { expect(next(h, l, 0).how).toBeNull(); expect(next(h, l, 1)).toEqual({ say: [say("ring.c.bye")], how: "talked" }); } });
});
