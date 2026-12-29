import { readFileSync } from "node:fs";
import { readCard } from "@taal/cards";
import { describe, expect, it } from "vitest";
import words from "../../../content/words/new/camera.json" with { type: "json" };
import more from "../../../content/words/new/watch.json" with { type: "json" };
import { HOW, system, WATCHED, type Brief } from "./brief.ts";
import { howItGoes, notBlind } from "./eyes.ts";

const card = readCard(readFileSync("content/moves/squat.yaml", "utf8"), "squat"), b: Brief = { card, now: null, reps: 5, tried: [], language: "en", careful: [], facts: [], today: [], said: [] };
describe("the coach while the camera counts along", () => {
  it("isn't told that it can't see, and is told what the camera is", () => {
    expect(WATCHED).not.toMatch(/You cannot see|You can't see them/); expect(HOW).toMatch(/You cannot see/); expect(WATCHED.split("\n")).toHaveLength(HOW.split("\n").length);
    const s = system({ ...b, eyes: { reps: 4, cue: "chest", clear: true } }, ""); expect(s).toContain("It counted 4 whole squats in this set. Their chest dropped"); expect(s).toContain(`"${words["camera.cue.chest"].en}"`); expect(s).toContain("No picture leaves their device"); expect(s).toContain(WATCHED);
    const unclear = system({ ...b, eyes: { reps: 4, cue: null, clear: false } }, ""); expect(unclear).toContain("can't make them out right now"); expect(unclear).not.toContain("4 whole");
  });
  it("has our own answer to 'am I doing it right', and never a yes when nothing was seen", () => {
    expect(howItGoes({ reps: 4, cue: "chest", clear: true }, "hi", card)).toBe(words["camera.cue.chest"].hi); expect(howItGoes({ reps: 4, cue: null, clear: true }, "ta", card)).toBe(words["camera.fine"].ta); expect(howItGoes({ reps: 4, cue: "chest", clear: false }, "en", card)).toBe(words["camera.unsure"].en);
  });
  it("knows another movement by its card: what was noticed, how to put it right, and where to stand", () => {
    const curl = readCard(readFileSync("content/moves/biceps_curl.yaml", "utf8"), "biceps_curl"), bad = curl.mistakes.find((m) => m.id === "elbows_forward")!, s = system({ ...b, card: curl, eyes: { reps: 1, cue: bad.id, clear: true } }, "");
    expect(s).toContain(`It counted 1 whole repetition of "${curl.names.en}" in this set. ${bad.looks}`); expect(s).toContain(`"${bad.fix}"`); expect(s).toContain(more["watch.told"].en); expect(s).not.toMatch(/dropped chest|shallow squat/);
    // a name that isn't on the card is nothing noticed, and the squat's own two aren't on this one
    for (const cue of ["chest", "lower", "nonsense"]) expect(howItGoes({ reps: 3, cue, clear: true }, "en", curl)).toBe(words["camera.fine"].en); expect(howItGoes({ reps: 3, cue: bad.id, clear: true }, "en", card)).toBe(words["camera.fine"].en);
    const press = readCard(readFileSync("content/moves/shoulder_press.yaml", "utf8"), "shoulder_press"), no = { reps: 0, cue: null, clear: false }; expect(howItGoes(no, "ta", press)).toBe(more["watch.unsure"].ta); expect(howItGoes(no, "ta", curl)).toBe(words["camera.unsure"].ta);
    expect(notBlind("I can't see you.", "en", curl)).toBe(more["watch.told"].en);
  });
  it("where nothing is looked for, it never says that nothing was noticed", () => {
    const press = readCard(readFileSync("content/moves/shoulder_press.yaml", "utf8"), "shoulder_press"), e = { reps: 3, cue: null, clear: true }; expect(howItGoes(e, "hi", press)).toBe(more["watch.only"].hi);
    const s = system({ ...b, card: press, eyes: e }, ""); expect(s).toContain("It looks for no mistake in this one."); expect(s).not.toContain("noticed nothing to change"); expect(s).not.toContain("may notice one thing");
  });
  it("asks nobody to keep the arms low in a jumping jack, because those aren't counted", () => { const jack = readCard(readFileSync("content/moves/jumping_jack.yaml", "utf8"), "jumping_jack"); expect(howItGoes({ reps: 3, cue: "arms_half", clear: true }, "en", jack)).toBe(more["watch.cue.arms_half"].en); });
  it("gets the very same words as ever without it", () => { const s = system(b, ""); expect(s).toContain(HOW); expect(s).not.toContain("THE CAMERA"); });
  it("never says it can't see them, in any language, and keeps the rest of the answer", () => {
    for (const [said, left] of [
      ["I can't see you. Keep your chest up.", "Keep your chest up."], ["Go a little lower. I cannot actually see you, so tell me.", "Go a little lower."], ["I’m not able to see you, but sit back.", ""], ["I don't see you. Knees over the toes.", "Knees over the toes."],
      ["मैं आपको देख नहीं सकता। सीना ऊपर रखिए।", "सीना ऊपर रखिए।"], ["आप मुझे दिखते नहीं। नीचे जाइए।", "नीचे जाइए।"], ["मुझे आप नहीं दिख रहे।", ""], ["मी तुम्हाला पाहू शकत नाही. छाती वर ठेवा.", "छाती वर ठेवा."],
      ["আমি আপনাকে দেখতে পাচ্ছি না। বুক উঁচু রাখুন।", "বুক উঁচু রাখুন।"], ["என்னால உங்களைப் பார்க்க முடியாது. மார்பை நிமிர்த்தி வையுங்க.", "மார்பை நிமிர்த்தி வையுங்க."], ["నేను మిమ్మల్ని చూడలేను. ఛాతీ పైకి ఉంచండి.", "ఛాతీ పైకి ఉంచండి."],
      ["હું તમને જોઈ શકતો નથી. છાતી ઊંચી રાખો.", "છાતી ઊંચી રાખો."], ["ನಾನು ನಿಮ್ಮನ್ನು ನೋಡಲು ಆಗುವುದಿಲ್ಲ. ಎದೆ ಮೇಲಕ್ಕೆ ಇರಲಿ.", "ಎದೆ ಮೇಲಕ್ಕೆ ಇರಲಿ."], ["എനിക്ക് നിങ്ങളെ കാണാൻ കഴിയില്ല. നെഞ്ച് ഉയർത്തി വെക്കൂ.", "നെഞ്ച് ഉയർത്തി വെക്കൂ."], ["ମୁଁ ଆପଣଙ୍କୁ ଦେଖିପାରୁ ନାହିଁ। ଛାତି ଉପରକୁ ରଖନ୍ତୁ।", "ଛାତି ଉପରକୁ ରଖନ୍ତୁ।"],
    ]) expect(notBlind(said, "en"), said).toBe(left || words["camera.told"].en);
    expect(notBlind("मुझे आप नहीं दिख रहे।", "hi")).toBe(words["camera.told"].hi);
  });
  it("leaves everything else as it was", () => {
    for (const said of ["If you can't see your toes, sit back a little.", "Don't look down. See the wall in front of you.", "I count four. Keep going.", "घुटने पंजों से आगे नहीं जाने चाहिए। सामने देखिए।", "नीचे मत देखिए।", words["camera.told"].en, ...["camera.told", "camera.fine", "camera.unsure"].flatMap((k) => Object.values(words[k as "camera.told"]))]) expect(notBlind(said, "en"), said).toBe(said);
  });
});
