// One made-up person with their own browser: a phone or a laptop, a language, a clock, and a voice that goes straight into the page's microphone.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const VOICE = { hi: "Lekha", en: "Rishi", te: "Geeta" }, spoken = new Map();
/** The Mac's own voice, as sound for the page. No credits are used to make it. */
export function sound(words, language) {
  const key = `${language} ${words}`;
  if (!spoken.has(key)) { const file = join(mkdtempSync(join(tmpdir(), "day-")), "said.wav"); execFileSync("say", ["-v", VOICE[language], "-o", file, "--data-format=LEI16@48000", words]); spoken.set(key, readFileSync(file).toString("base64")); }
  return spoken.get(key);
}
export const microphone = () => {
  let mix, out; const get = () => { if (!mix) { mix = new AudioContext(); out = mix.createMediaStreamDestination(); const hush = mix.createGain(), tone = mix.createOscillator(); hush.gain.value = 0; tone.connect(hush).connect(out); tone.start(); } return mix; };
  navigator.mediaDevices.getUserMedia = async () => { get(); return out.stream.clone(); };
  window.speakUp = async (base64) => { get(); await mix.resume(); const bytes = Uint8Array.from(atob(base64), (x) => x.charCodeAt(0)), s = mix.createBufferSource(); s.buffer = await mix.decodeAudioData(bytes.buffer); s.connect(out); s.start(); await new Promise((ok) => { s.onended = ok; }); };
};

/** Everything a test day can do. `check` writes down whether a thing held. */
export async function person(browser, { url, language = "en", name, phone = false, no3d = false, zone = "Asia/Kolkata", clock, out }) {
  const context = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 800 }, deviceScaleFactor: 1, hasTouch: phone, isMobile: phone, permissions: ["microphone"], locale: "en-IN", timezoneId: zone, colorScheme: "dark" });
  await context.addInitScript(microphone);
  if (no3d) await context.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...more) { return /webgl/i.test(kind) ? null : get.call(this, kind, ...more); }; });
  const page = await context.newPage(), results = [], broke = []; page.setDefaultTimeout(30_000);
  if (clock) await page.clock.install({ time: new Date(clock) });
  page.on("pageerror", (e) => broke.push(e.message.slice(0, 200)));
  let shots = 0;
  const said = () => page.locator("[role=dialog]").innerText().then((t) => t.replace(/\n+/g, " / ")).catch(() => "");
  const wait = (ms) => page.waitForTimeout(ms);
  // Everything the coach's panel has shown, with the second it came.
  const began = Date.now(), shown = []; let on = true;
  void (async () => { while (on) { const now = await said(); if (now && now !== shown.at(-1)?.words) shown.push({ at: (Date.now() - began) / 1000, words: now }); await new Promise((ok) => setTimeout(ok, 180)); } })();
  const until = async (what, ms = 25_000) => { const end = Date.now() + ms; while (Date.now() < end) { const v = await Promise.resolve(what()).catch(() => null); if (v) return v; await wait(150); } return null; };
  const me = {
    page, results, broke, wait, until, shown, panel: said,
    check(what, held, seen = "") { results.push({ what, held: Boolean(held) }); console.log(`  ${held ? "yes" : "NO "}  ${what}${!held && seen ? `\n         saw: ${String(seen).slice(0, 400)}` : ""}`); return Boolean(held); },
    open: (path) => page.goto(url + path, { waitUntil: "load" }),
    tap: (label, where = page) => where.getByRole("button", { name: label }).or(where.getByRole("link", { name: label })).or(where.getByRole("checkbox", { name: label })).filter({ visible: true }).first().click(),
    /** Out loud. Comes back when the last word has been said. */
    say: (words, l = language) => page.evaluate((b) => window.speakUp(b), sound(words, l)),
    async type(words) { const box = page.locator("[role=dialog] input"); await box.waitFor({ state: "visible" }); await box.fill(words); await page.keyboard.press("Enter"); },
    /** Waits for something the panel shows from now on. */
    async shows(words, ms) { const from = Math.max(0, shown.length - 1); return until(() => shown.slice(from).find((x) => words.test(x.words)), ms); },
    async shot(what) { if (!out) return; mkdirSync(out, { recursive: true }); await page.screenshot({ path: `${out}/${name}-${String(++shots).padStart(2, "0")}-${what}.jpg`, type: "jpeg", quality: 80 }); },
    /** What the device has written down. */
    kept: (table) => page.evaluate((t) => new Promise((ok, no) => { const r = indexedDB.open("taal"); r.onerror = () => no(r.error); r.onsuccess = () => { const q = r.result.transaction(t).objectStore(t).getAll(); q.onsuccess = () => { r.result.close(); ok(q.result); }; }; }), table),
    async close() { on = false; await context.close(); },
  };
  return me;
}
