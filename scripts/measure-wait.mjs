// How long someone really waits, everything included: the page, the silence that ends a sentence, the way to our server and back, the danger check, the answer and its first sound.
// A voice of this Mac asks in a real browser during a real lesson. Real calls: about 0.5 credits.
//
//   node scripts/measure-wait.mjs [http://127.0.0.1:3320]
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openBrowser } from "../tests/pictures.browser.mjs";

const url = process.argv[2] ?? "http://127.0.0.1:3320", dir = mkdtempSync(join(tmpdir(), "wait-"));
let files = 0;
const sound = (words, voice) => { const f = join(dir, `${files++}.wav`); execFileSync("say", ["-v", voice, "-o", f, "--data-format=LEI16@48000", words]); return readFileSync(f).toString("base64"); };
const ASK = {
  en: ["Rishi", ["How deep should I go?", "Where should my weight be?", "What should my knees do?", "Should I breathe in or out when I come up?", "Can I hold on to a chair?"], ["Stop", "Stop", "Stop"], "Go on"],
  hi: ["Lekha", ["कितना नीचे जाना है?", "वज़न पैर के किस हिस्से पर रहे?", "घुटने कहाँ रहने चाहिए?", "ऊपर आते समय साँस छोड़नी है?", "क्या मैं कुर्सी पकड़ सकता हूँ?"], ["रुको", "रुको", "रुको"], "चलो"],
};
const inPage = () => {
  const log = (window.log = []), start = AudioBufferSourceNode.prototype.start; let mine = false, mix, out;
  AudioBufferSourceNode.prototype.start = function (when = 0, ...more) { if (!mine) { let loud = 0; const d = this.buffer.getChannelData(0); while (loud < d.length && Math.abs(d[loud]) < 0.01) loud++; log.push({ what: "sound", at: performance.now() + Math.max(0, when - this.context.currentTime) * 1000 + (loud / this.buffer.sampleRate) * 1000 + (this.context.outputLatency || 0) * 1000 }); } return start.call(this, when, ...more); };
  const get = () => { if (!mix) { mix = new AudioContext(); out = mix.createMediaStreamDestination(); const hush = mix.createGain(), tone = mix.createOscillator(); hush.gain.value = 0; tone.connect(hush).connect(out); tone.start(); } return mix; };
  navigator.mediaDevices.getUserMedia = async () => { get(); return out.stream.clone(); };
  /** Gives back when the first and the last letter were heard, without the silence around them. */
  window.speakUp = async (base64) => {
    get(); await mix.resume(); const bytes = Uint8Array.from(atob(base64), (x) => x.charCodeAt(0)), s = mix.createBufferSource(); s.buffer = await mix.decodeAudioData(bytes.buffer); s.connect(out);
    const d = s.buffer.getChannelData(0), r = s.buffer.sampleRate; let a = 0, z = d.length - 1; while (a < z && Math.abs(d[a]) < 0.02) a++; while (z > a && Math.abs(d[z]) < 0.02) z--;
    mine = true; s.start(); mine = false; const t = performance.now(); await new Promise((ok) => { s.onended = ok; }); return { first: t + (a / r) * 1000, last: t + (z / r) * 1000 };
  };
  addEventListener("DOMContentLoaded", () => { let was = ""; new MutationObserver(() => { const now = document.querySelector("[role=dialog]")?.innerText.replace(/\n+/g, " / ") ?? ""; if (now !== was) { was = now; log.push({ what: "panel", at: performance.now(), words: now }); } }).observe(document.documentElement, { subtree: true, childList: true, characterData: true }); });
};
const middle = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? Math.round(s[Math.floor(s.length / 2)]) : null; }, longest = (a) => (a.length ? Math.round(Math.max(...a)) : null);
const browser = await openBrowser();
for (const [language, [voice, questions, stops, on]] of Object.entries(ASK)) {
  const c = await browser.newContext({ viewport: { width: 1280, height: 800 }, permissions: ["microphone"], locale: "en-IN" }); await c.addInitScript(inPage); await c.addInitScript((l) => localStorage.setItem("taal.language", l), language);
  const p = await c.newPage(); await p.goto(`${url}/try`); await p.waitForTimeout(4000);
  await p.locator("main button").filter({ hasText: language === "hi" ? "इनमें से कुछ नहीं" : "None of these" }).first().click(); await p.waitForTimeout(6500);
  const say = (w) => p.evaluate((b) => window.speakUp(b), sound(w, voice)), log = () => p.evaluate(() => window.log), panel = () => p.locator("[role=dialog]").innerText().then((t) => t.split("\n")[0]);
  const waits = [], halts = [], stopped = [];
  for (const q of questions) {
    const speaking = /Speaking|बोल/.test(await panel()), t = await say(q); await p.waitForTimeout(6000); const all = await log();
    const heard = all.find((x) => x.what === "sound" && x.at > t.last + 60), quiet = all.find((x) => x.what === "panel" && x.at > t.first && /^(Listening|सुन)/.test(x.words));
    if (heard) waits.push(heard.at - t.last); if (speaking && quiet) halts.push(quiet.at - t.first);
    console.log(`  ${language} "${q}": first word after ${heard ? Math.round(heard.at - t.last) : "?"} ms${speaking && quiet ? `, held after ${Math.round(quiet.at - t.first)} ms` : ""}`); const now = await p.locator("[role=dialog]").innerText(); if (/^(Stop here|यहीं रुकें)/.test(now)) { console.log(`     it stopped for danger: ${now.replace(/\n+/g, " / ").slice(0, 200)}`); break; } await p.waitForTimeout(3500);
  }
  for (const w of stops) {
    const t = await say(w); await p.waitForTimeout(3500); const at = (await log()).find((x) => x.what === "panel" && x.at > t.last && /Holding still|रुके|रुक/.test(x.words)); if (at) stopped.push(at.at - t.last); console.log(`  ${language} "${w}": ${at ? `${Math.round(at.at - t.last)} ms` : (await panel())}`);
    await say(on); await p.waitForTimeout(5000);
  }
  console.log(`${language}: last word to first word ${middle(waits)} ms in the middle, ${longest(waits)} at most, of ${waits.length}. Coach holds ${middle(halts)} ms after someone starts, ${longest(halts)} at most, of ${halts.length}. Spoken stop ${middle(stopped)} ms, ${longest(stopped)} at most, of ${stopped.length}.`);
  await c.close();
}
await browser.close();
