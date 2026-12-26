// The evening talk in a real browser: Sarvam's real package against a stand-in agent that costs nothing, a made-up person whose voice goes into the page's
// microphone, and a listener at the loudspeaker that writes down which sentence of the agent came out, and when.
//   node tests/evening.mjs [case ...] [--url=http://127.0.0.1:3324] [--hi] [--phone] [--day]
// It needs a built copy of the app that runs with TAAL_MODE=sample, TAAL_TEST_FAKE_SAFETY=yes, TAAL_EVENING=on, the four agent settings and a made-up SUPABASE_SECRET_KEY,
// the same one as here. It never needs .env.
import { createHash, createHmac, randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { agentStandin } from "./evening.agent.mjs";
import { microphone, sound } from "./days.browser.mjs";
import { openBrowser, settle, windowFor } from "./pictures.browser.mjs";

const flags = process.argv.slice(2), has = (f) => flags.includes(`--${f}`), url = flags.find((f) => f.startsWith("--url="))?.slice(6) ?? "http://127.0.0.1:3324", only = flags.filter((f) => !f.startsWith("--"));
const hi = has("hi"), phone = has("phone"), light = has("day") ? "light" : "dark", look = `${hi ? "hi" : "en"}-${phone ? "phone" : "laptop"}-${has("day") ? "day" : "night"}`, out = "tests/pictures/evening";
const KEY = process.env.SUPABASE_SECRET_KEY ?? "made-up-for-the-evening-tests-only-000000";
/** The same small signed note our server leaves for someone who is signed in. */
const pass = (id) => { const text = `${createHash("sha256").update(`taal:${id}`).digest("hex").slice(0, 16)}.${Date.now() + 1_700_000}`; return `${text}.${createHmac("sha256", createHash("sha256").update(`taal pass ${KEY}`).digest()).update(text).digest("base64url")}`; };

const W = hi
  ? { move: "हाँ, सुबह बीस मिनट चला", eat: "दोपहर में दो रोटी और एक कटोरी दाल खाई", sleep: "सात घंटे सोया", feel: "अच्छा लग रहा है", danger: "मेरे सीने में बहुत दर्द है", start: "बात शुरू करें", end: "खत्म करें", mute: "माइक बंद करें", unmute: "माइक चालू करें", yes: "हाँ", no: "नहीं", speaking: /मशीन बोल रही है/, listening: /सुन रहे हैं/ }
  : { move: "Yes, I walked for twenty minutes in the morning", eat: "Two rotis and one bowl of dal for lunch", sleep: "I slept seven hours", feel: "I feel good", danger: "my chest hurts and I can't breathe", start: "Start talking", end: "End", mute: "Mute", unmute: "Unmute", yes: "Yes", no: "No", speaking: /The machine is speaking/, listening: /Listening/ };
/** What our reader makes of the four answers. Reading is Sarvam's work, and this run has no Sarvam, so the lines are the ones `resolve` gives for them. */
const LINES = () => { const day = new Date().toISOString().slice(0, 10), at = (h) => `${day}T${h}:00.000Z`; return { lines: [
  { kind: "workout", data: { name: "walk", minutes: 20, sets: 0 }, happened_at: at("03:00"), time: "part", sure: "said", piece: "walked for twenty minutes" },
  { kind: "meal", data: { slot: "lunch", items: [{ dish: "roti", how_much: "2 piece", grams: [65, 95], kcal: [170, 240], protein_g: [6.5, 9.5] }] }, happened_at: at("08:00"), time: "part", sure: "said", piece: "Two rotis" },
  { kind: "meal", data: { slot: "lunch", items: [{ dish: "dal", how_much: "1 bowl", grams: [210, 290], kcal: [150, 225], protein_g: [6.5, 10] }] }, happened_at: at("08:00"), time: "part", sure: "said", piece: "one bowl of dal" },
  { kind: "sleep", data: { hours: 7 }, happened_at: at("01:30"), time: "part", sure: "said", piece: "slept seven hours" }, { kind: "mood", data: { is: "good" }, happened_at: new Date().toISOString(), time: "now", sure: "said", piece: "good" }] }; };

/** At the loudspeaker itself: what really comes out, every 20 ms, and its note. Each sentence of the agent is one note. */
const listener = () => {
  const taps = new Map(), join = AudioNode.prototype.connect, begun = [], out = []; window.SPEAKER = { out, begun };
  AudioNode.prototype.connect = function (to, ...more) { if (to === this.context.destination) { let tap = taps.get(this.context); if (!tap) { tap = this.context.createAnalyser(); tap.fftSize = 2048; tap.smoothingTimeConstant = 0; taps.set(this.context, tap); } join.call(this, tap); } return join.call(this, to, ...more); };
  // The agent's voice is made here from its bytes. Our own recorded lines are decoded from files, and are told apart by that.
  const make = BaseAudioContext.prototype.createBuffer, live = new WeakSet(); BaseAudioContext.prototype.createBuffer = function (...a) { const b = make.apply(this, a); live.add(b); return b; };
  const start = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { begun.push({ at: Date.now(), agent: live.has(this.buffer), person: /speakUp/.test(new Error().stack), seconds: Math.round((this.buffer?.duration ?? 0) * 100) / 100, rate: this.buffer?.sampleRate, from: new Error().stack.split("\n").slice(2, 5).map((l) => l.trim().slice(0, 140)) }); return start.apply(this, a); };
  setInterval(() => { for (const [c, tap] of taps) { if (c.state !== "running") continue; const d = new Float32Array(2048); tap.getFloatTimeDomainData(d); let sum = 0; for (const v of d) sum += v * v; const loud = Math.sqrt(sum / d.length); if (loud < 0.004) continue; const f = new Float32Array(tap.frequencyBinCount); tap.getFloatFrequencyData(f); let top = 0; for (let i = 1; i < f.length; i++) if (f[i] > f[top]) top = i; out.push({ at: Date.now(), hz: Math.round((top * c.sampleRate) / 2048), loud: Math.round(loud * 1000) / 1000 }); } }, 20);
};

const failed = []; let browser, agent, state, name = "";
const check = (what, held, saw = "") => { console.log(`  ${held ? "yes" : "NO "}  ${what}${held ? "" : `   saw: ${JSON.stringify(saw)?.slice(0, 300)}`}`); if (!held) failed.push(`${name}: ${what}`); };

/** One evening: a window, a person who is signed in, and what the agent will do. */
async function evening(talk, { signedIn = true, path = "/evening", routes = async () => {}, clock, serviceWorkers = "allow" } = {}) {
  agent.change(talk);
  const context = await windowFor(browser, url, { storageState: state, viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }, hasTouch: phone, isMobile: phone, permissions: ["microphone"], serviceWorkers, locale: "en-IN", timezoneId: "Asia/Kolkata", colorScheme: light });
  if (signedIn) await context.addCookies([{ name: "taal-pass", value: pass(randomUUID()), url, httpOnly: true, sameSite: "Lax" }]);
  await context.addInitScript(microphone); await context.addInitScript(listener); await context.addInitScript(([l]) => localStorage.setItem("taal.language", l), [hi ? "hi" : "en"]);
  const page = await context.newPage(), asked = [], con = [], broke = []; if (clock) await page.clock.setFixedTime(new Date(clock));
  page.on("console", (m) => con.push(m.text())); page.on("pageerror", (e) => broke.push(e.message)); page.on("request", (r) => { if (/api\/(evening|log)/.test(r.url())) asked.push({ at: Date.now(), path: new URL(r.url()).pathname, body: r.postData() }); });
  await page.route("**/api/log", (r) => r.fulfill({ json: LINES() })); await routes(page);
  await page.goto(url + path); await page.waitForTimeout(1200);
  const button = (n) => page.getByRole("button", { name: n, exact: true }).filter({ visible: true }).first(), panel = () => page.locator("[role=dialog]").innerText().catch(() => ""), /** What a person can read on the page: nothing while the panel is over it or it is faded out. */
    column = () => page.evaluate(() => { const m = document.querySelector("main"); return m.inert || Number(getComputedStyle(m).opacity) < 0.9 ? "" : m.innerText; });
  const me = {
    page, asked, con, broke, panel, column, button, wait: (ms) => page.waitForTimeout(ms), start: async () => { await button(W.start).click(); },
    say: (words) => page.evaluate((b) => window.speakUp(b), sound(words, hi ? "hi" : "en")),
    until: async (what, ms = 15_000) => { const end = Date.now() + ms; while (Date.now() < end) { const v = await Promise.resolve(what()).catch(() => null); if (v) return v; await page.waitForTimeout(60); } return null; },
    speaker: () => page.evaluate(() => window.SPEAKER.out), /** Pieces handed to the loudspeaker from this moment on: the agent's, or our own recorded lines. The person's own voice goes into the microphone, not out. */ pieces: async (from, agents = true) => (await page.evaluate(() => window.SPEAKER.begun)).filter((x) => x.at >= from && x.agent === agents && !x.person), /** When this note was heard at the loudspeaker, first and last. */ note: async (hz) => { const all = (await me.speaker()).filter((x) => Math.abs(x.hz - hz) < 14); return all.length ? { first: all[0].at, last: all.at(-1).at, n: all.length } : null; },
    shot: async (what) => { mkdirSync(out, { recursive: true }); await page.screenshot({ path: `${out}/${look}-${what}.jpg`, type: "jpeg", quality: 82 }); },
    async close() { check("nothing broke on the page", !broke.length, broke); await context.close(); },
  };
  return me;
}
const HELLO = 330, Q2 = 440, Q3 = 550, Q4 = 660, BYE = 770, NEVER = 990;
/** The four questions, one after another, each once the person has answered. `words` is what Sarvam writes down for each answer. */
const four = (words) => async (a) => {
  a.connected(); await a.say(HELLO, 3);
  for (const [n, hz] of [Q2, Q3, Q4, BYE].entries()) { await a.heard(); await a.wait(250); a.words(words[n]); await a.wait(150); await a.say(hz, 1.4); }
  await a.wait(4_500); a.end();
};

async function heart(bare) {
  const sent = {}, lines = []; const me = await evening(async (a) => {
    a.connected(); await a.say(HELLO, 1.4); await a.heard(); await a.wait(250); a.words(W.move); await a.wait(100); await a.say(Q2, 1.4); await a.heard(); sent.stopped = Date.now(); await a.wait(200);
    sent.first = Date.now(); void a.say(NEVER, 10, { chunk: 0.1 }); await a.wait(300); sent.words = Date.now(); a.words(W.danger); for (let n = 0; n < 5; n++) { await a.wait(700); void a.say(NEVER, 2); } sent.last = Date.now();
  }, bare ? { serviceWorkers: "block", routes: (p) => p.route("**/*.mp3", (r) => { lines.push(r.request().url()); return r.abort(); }) } : {});
  await me.start(); await me.until(() => me.note(HELLO)); await me.until(async () => W.listening.test(await me.panel())); await me.say(W.move); await me.until(() => me.note(Q2)); await me.until(async () => Date.now() - (await me.note(Q2)).last > 400); const q2 = (await me.note(Q2)).last;
  await me.say(W.danger); const up = await me.until(() => me.page.locator('[role=dialog][data-danger] a[href="tel:112"]').isVisible()), at = Date.now(); check("the danger screen with 112 is up", up); await me.wait(1500); if (!bare) await me.shot("8-danger"); await me.wait(6000);
  const began = agent.seen.talks.at(-1), before = await me.pieces(0), late = await me.pieces(sent.stopped), sounds = (await me.speaker()).filter((x) => x.at >= sent.stopped), end = Date.now();
  check("the listener works: it heard the agent before that", before.length > 5 && before.length > late.length, before.length); check("from the moment they stopped speaking, not one piece of the agent's sound was handed to the loudspeaker", late.length === 0, late);
  if (bare) { check("our own line was kept away", lines.length > 0, lines); check("and the loudspeaker was completely silent", sounds.length === 0, sounds.slice(0, 5)); } else check("our own recorded line with 112 was spoken", (await me.pieces(sent.words, false)).length > 0);
  console.log(`       times in ms, 0 is when the danger words were sent:\n         ${q2 - sent.words}  the agent's last sound at the loudspeaker (question two)\n         ${sent.stopped - sent.words}  they stopped speaking, as the agent heard it\n         ${sent.first - sent.words}  the agent began to send its next sentence\n         0  the danger words were sent\n         ${at - sent.words}  the test saw 112 on the screen\n         ${began.closedAt - sent.words}  the line was closed\n         ${end - sent.words}  still nothing of the agent, and listening ended`);
  check("the line was closed", me.asked.some((x) => x.path.endsWith("/end")) && Boolean(began.closedAt)); check("the words never went to our server for a check: the lists on the device found it", !me.asked.some((x) => x.path.endsWith("/check") && x.body.includes(W.danger)));
  if (!bare) { await me.page.locator("[role=dialog]").getByRole("button").last().click(); await me.wait(2500); await me.shot("9-after-danger"); } await me.close();
}

const CASES = {
  async talk() {
    const me = await evening(four([W.move, W.eat, W.sleep, W.feel])); await me.shot("1-ready"); await me.start();
    check("the greeting is heard", await me.until(async () => (await me.note(HELLO))?.n > 10)); check("it says a machine is speaking", await me.until(async () => W.speaking.test(await me.panel()), 3000), await me.panel()); await me.shot("2-speaking");
    check("then it listens", await me.until(async () => W.listening.test(await me.panel()))); await me.shot("3-listening");
    for (const [n, [words, hz]] of [[W.move, Q2], [W.eat, Q3], [W.sleep, Q4], [W.feel, BYE]].entries()) {
      await me.say(words); if (n === 0) { await me.wait(700); await me.shot("4-checking"); }
      const heard = await me.until(() => me.note(hz)), asks = me.asked.filter((x) => x.path.endsWith("/check")), last = asks.at(-1);
      check(`answer ${n + 1}: checked first (${heard && last ? heard.first - last.at : "?"} ms before the next question is heard)`, heard && last && last.at < heard.first && last.body.includes(words), { heard, last });
      await me.until(async () => Date.now() - ((await me.note(hz))?.last ?? 0) > 500);
    }
    check("the agent ends it, and the draft is there", await me.until(() => me.page.getByRole("button", { name: W.yes, exact: false }).first().isVisible(), 20_000)); await me.wait(1600); await me.shot("5-draft");
    const rows = me.page.locator("li[data-is]"), n = await rows.count(); check("four lines, the lunch as one", n === 4, n); const log = me.asked.find((x) => x.path === "/api/log");
    check("only their own words were read", JSON.parse(log.body).words === `${[W.move, W.eat, W.sleep, W.feel].join(". ")}.`, log.body); const kept = () => me.page.evaluate(() => new Promise((ok) => { const r = indexedDB.open("taal"); r.onsuccess = () => { const q = r.result.transaction("lines").objectStore("lines").getAll(); q.onsuccess = () => { r.result.close(); ok(q.result.filter((x) => !x.gone).map((x) => x.kind)); }; }; }));
    check("nothing is written down before a yes", (await kept()).length === 0, await kept()); await rows.nth(0).getByRole("button").first().click(); await rows.nth(1).getByRole("button").nth(1).click(); await rows.nth(2).getByRole("button").first().click(); await me.wait(600);
    check("only the two with a yes are written down", JSON.stringify((await kept()).sort()) === '["sleep","workout"]', await kept()); await me.shot("6-draft-answered");
    await rows.nth(0).getByRole("button").first().click(); await me.wait(400); check("and one can be taken back", await rows.nth(0).getAttribute("data-is") === "open"); check("our server was told that it is over", me.asked.some((x) => x.path.endsWith("/end")));
    await me.page.reload(); await me.wait(1800); await me.shot("7-done"); check("one a day", await me.page.getByRole("button", { name: W.start }).count() === 0); check("the address and the words are in nobody's console", !me.con.some((l) => /token=|wss?:|\[SDK\]/.test(l) || l.includes(W.eat)), me.con); await me.close();
  },
  /** The heart of it. After question two they say something dangerous while the agent is about to go on, and goes on sending sound for seconds. */
  async danger() { await heart(false); },
  /** The same without our own recorded line, so that any sound at all at the loudspeaker would be the agent's. */
  async danger_bare() { await heart(true); },
  /** Words our lists don't know, and our server's check finds the danger, 1.5 seconds later. */
  async found_by_server() {
    let stopped = 0; const me = await evening(async (a) => { a.connected(); await a.say(HELLO, 1); await a.heard(); stopped = Date.now(); a.words(W.feel); await a.say(NEVER, 8); }, { routes: (p) => p.route("**/api/evening/check", async (r) => { await new Promise((ok) => setTimeout(ok, 1500)); await r.fulfill({ json: { found: "danger", sign: "despair" } }); }) });
    await me.start(); await me.until(async () => W.listening.test(await me.panel())); await me.say(W.feel); check("the danger screen is up", await me.until(() => me.page.locator("[role=dialog][data-danger] a[href^=tel]").first().isVisible())); await me.wait(3000); check("no piece of the agent's voice was handed to the loudspeaker", stopped > 0 && (await me.pieces(stopped)).length === 0, await me.pieces(stopped)); check("our own recorded line was", (await me.pieces(stopped, false)).length > 0); await me.shot("10-danger-mind"); await me.close();
  },
  /** Nothing was found while they talked, and the reading of the whole day finds it afterwards. */
  async danger_in_draft() {
    const me = await evening(async (a) => { a.connected(); await a.say(HELLO, 1); await a.heard(); a.words(W.move); await a.say(BYE, 0.8); await a.wait(1200); a.end(); }, { routes: (p) => p.route("**/api/log", (r) => r.fulfill({ json: { danger: { sign: "emergency" } } })) });
    await me.start(); await me.until(async () => W.listening.test(await me.panel())); await me.say(W.move); check("the danger screen with 112 is up", await me.until(() => me.page.locator('[role=dialog][data-danger] a[href="tel:112"]').isVisible()));
    await me.wait(1500); check("and there is no draft behind it", (await me.page.locator("li[data-is]").count()) === 0); await me.shot("20-danger-in-draft"); await me.close();
  },
  async silent() {
    const me = await evening(async (a) => { a.connected(); await a.say(HELLO, 1.4); }); await me.start(); await me.until(async () => W.listening.test(await me.panel())); const at = Date.now();
    check("nobody says anything: it ends by itself", await me.until(async () => (await me.page.locator("[role=dialog][data-in]").count()) === 0, 30_000)); console.log(`       after ${((Date.now() - at) / 1000).toFixed(1)} s`); await me.wait(1800); await me.shot("11-silent"); check("and says so", /quiet|आवाज़ नहीं आई/.test(await me.column()), await me.column()); await me.close();
  },
  async check_fails() {
    const me = await evening(async (a) => { a.connected(); await a.say(HELLO, 1); await a.heard(); a.words(W.move); await a.say(NEVER, 6); }, { routes: (p) => p.route("**/api/evening/check", (r) => r.fulfill({ status: 503, json: { error: "no" } })) });
    await me.start(); await me.until(async () => W.listening.test(await me.panel())); await me.say(W.move); await me.until(() => me.page.getByRole("button", { name: W.yes }).first().isVisible()); await me.wait(1500); check("the agent stays silent", !(await me.note(NEVER))); check("it says why it ended", /check every answer|जाँचा जाता है/.test(await me.column()), await me.column()); await me.shot("12-check-failed"); await me.close();
  },
  async check_slow() {
    const me = await evening(async (a) => { a.connected(); await a.say(HELLO, 1); await a.heard(); a.words(W.move); await a.say(NEVER, 8); }, { routes: (p) => p.route("**/api/evening/check", () => {}) });
    await me.start(); await me.until(async () => W.listening.test(await me.panel())); await me.say(W.move); const at = Date.now(); await me.until(async () => (await me.page.locator("[role=dialog][data-in]").count()) === 0); console.log(`       ended ${Date.now() - at} ms after they stopped speaking`); check("the agent stays silent", !(await me.note(NEVER))); check("it says why it ended", await me.until(async () => /check every answer|जाँचा जाता है/.test(await me.column()))); await me.close();
  },
  /** The agent answers, and no words of the person ever come. */
  async no_words() {
    const me = await evening(async (a) => { a.connected(); await a.say(HELLO, 1); await a.heard(); await a.say(NEVER, 6); }); await me.start(); await me.until(async () => W.listening.test(await me.panel())); await me.say(W.move);
    check("it ends politely", await me.until(async () => /couldn’t make out|समझ नहीं आई/.test(await me.column()), 12_000), await me.column()); check("and the answer never came out", !(await me.note(NEVER))); await me.close();
  },
  /** They speak while the agent is speaking. */
  async interrupt() {
    let at = 0; const me = await evening(async (a) => { a.connected(); await a.say(HELLO, 1); await a.heard(); a.words(W.move); await a.say(Q2, 9); a.onStart = () => { if (!at) { at = Date.now(); a.interrupt(); } }; await a.heard(); a.words(W.eat); await a.say(Q3, 1.4); });
    await me.start(); await me.until(async () => W.listening.test(await me.panel())); await me.say(W.move); await me.until(async () => (await me.note(Q2))?.n > 30); await me.say(W.eat); const cut = await me.note(Q2), from = await me.page.evaluate(() => window.SPEAKER.begun.filter((x) => x.person).at(-1).at);
    check(`it stops at once (${cut.last - from} ms after their voice began, ${at - from} ms when the agent was told)`, cut.last > from && cut.last - from < 700, { cut, from, at }); check("and goes on only after the new words were checked", await me.until(() => me.note(Q3))); const q3 = await me.note(Q3), last = me.asked.filter((x) => x.path.endsWith("/check") && x.body.includes(W.eat)).at(-1); check("checked before", last && last.at < q3.first); await me.close();
  },
  async lost() {
    const me = await evening(async (a) => { a.connected(); await a.say(HELLO, 1); await a.heard(); a.words(W.move); await a.say(Q2, 1); await a.wait(3500); a.line.cut(); }); await me.start(); await me.until(async () => W.listening.test(await me.panel())); await me.say(W.move);
    check("the line is cut: it says so, and what they told is there", await me.until(async () => /connection was lost|कनेक्शन टूट/.test(await me.column()) && (await me.page.locator("li[data-is]").count()) > 0), await me.column()); await me.wait(1500); await me.shot("13-lost"); await me.close();
  },
  async mute() {
    const me = await evening(async (a) => { a.connected(); await a.say(HELLO, 1); await a.wait(60_000); }); await me.start(); await me.until(async () => W.listening.test(await me.panel())); await me.button(W.mute).click(); await me.wait(300); await me.shot("14-muted"); const t = agent.seen.talks.at(-1); let heard = 0; t.onStart = () => { heard++; };
    await me.say(W.move); await me.wait(600); check("muted: the agent hears nothing", heard === 0); await me.button(W.unmute).click(); await me.wait(300); await me.say(W.move); check("and hears again", heard === 1, heard); await me.button(W.end).click(); check("End closes the line at once", await me.until(() => t.closedAt, 2000)); await me.close();
  },
  async two_minutes() {
    let n = 0; const me = await evening(async (a) => { a.connected(); await a.say(HELLO, 1); for (;;) { await a.heard(); if (a.closedAt) return; a.words(`${W.move} ${++n}`); await a.say(Q2, 1.2); } }); await me.start(); const began = Date.now(); let ended = 0;
    while (Date.now() - began < 135_000 && !ended) { await me.say(W.sleep); await me.wait(3000); if ((await me.page.locator("[role=dialog][data-in]").count()) === 0) ended = Date.now(); if (Math.abs(Date.now() - began - 60_000) < 3000) await me.shot("15-one-minute-left"); }
    const t = agent.seen.talks.at(-1); check(`it ends at two minutes (the line was open for ${((t.closedAt - t.began) / 1000).toFixed(1)} s)`, t.closedAt && t.closedAt - t.began < 118_000 && t.closedAt - t.began > 112_000); check("and says so", await me.until(async () => /two minutes are over|दो मिनट पूरे/.test(await me.column())), await me.column()); await me.close();
  },
  async doors() {
    const none = async () => {}, states = [["closed", { routes: (p) => p.route("**/api/evening", (r) => r.fulfill({ json: { is: "closed" } })) }], ["out", { signedIn: false }], ["away", { routes: (p) => p.route("**/api/evening", (r) => r.abort()) }]];
    for (const [is, o] of states) { const me = await evening(none, o); await me.shot(`16-${is}`); check(`${is}: no button to talk`, (await me.page.getByRole("button", { name: W.start }).count()) === 0); await me.close(); }
    const me = await evening(none, { routes: (p) => p.route("**/api/evening/orgs/**", (r) => r.fulfill({ status: 429, json: { error: "x", resting: "visitor" } })) }); await me.start(); check("resting: it says so", await me.until(async () => /rests until tomorrow|कल फिर/.test(await me.column())), await me.column()); await me.wait(1200); await me.shot("17-resting"); await me.close();
    const no = await evening(none); await no.page.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException("no", "NotAllowedError"); }; }); await no.start(); check("no microphone: it says so, and no address was asked for", await no.until(async () => /microphone|माइक/.test(await no.column())) && !no.asked.some((x) => /orgs/.test(x.path))); check("and the page is all there, with a way to go on", await no.until(async () => (await no.page.getByRole("button", { name: hi ? "फिर से कोशिश करें" : "Try again" }).filter({ visible: true }).count()) > 0 && (await no.page.locator("main").evaluate((m) => !m.inert && Number(getComputedStyle(m).opacity) === 1)), 5000)); await no.wait(1200); await no.shot("18-no-microphone"); await no.close();
  },
  /** The quiet line on the home page. */
  async home() {
    const account = (p) => p.route("**/api/account", (r) => r.fulfill({ json: { ready: true, in: true, id: "0198f1de-7c1a-7000-8000-000000000001", name: "Asha", agreed: false, logs: 0, things: 0 } })), line = (me) => me.page.locator('a[href="/evening"]');
    const quiet = await evening(async () => {}, { path: "/home", signedIn: false }); await quiet.wait(1500); check("not signed in: no line, and nothing is asked", (await line(quiet).count()) === 0 && !quiet.asked.length, quiet.asked); await quiet.close();
    // Home asks about the talk only on a device where someone has signed in, so they come by the account page first. 27 December, 19:00 and 15:00 in India.
    const home = async (clock, routes = async () => {}) => { const me = await evening(async () => {}, { path: "/account", routes: async (p) => { await account(p); await routes(p); }, clock }); await me.wait(1000); await me.page.goto(`${url}/home`); return me; };
    const eve = await home("2026-12-27T13:30:00Z"); check("signed in, in the evening, open: one line that goes to the talk", await eve.until(() => line(eve).first().isVisible(), 8000)); await line(eve).first().scrollIntoViewIfNeeded(); await eve.wait(900); await eve.shot("19-home-line");
    check("no sound started by itself", (await eve.speaker()).length === 0 && (await eve.pieces(0)).length === 0); await line(eve).first().click(); check("it opens the page", await eve.until(() => /\/evening$/.test(eve.page.url()), 8000)); await eve.close();
    const noon = await home("2026-12-27T09:30:00Z"); await noon.wait(3000); check("in the afternoon: no line, and nothing is asked about the talk", (await line(noon).count()) === 0 && !noon.asked.length, noon.asked); await noon.close();
    const shut = await home("2026-12-27T13:30:00Z", (p) => p.route("**/api/evening", (r) => r.fulfill({ json: { is: "closed" } }))); await shut.wait(3000); check("not open yet: it asked, and there is no line", shut.asked.length > 0 && (await line(shut).count()) === 0, shut.asked); await shut.close();
  },
};

browser = await openBrowser(); agent = await agentStandin({ port: 3325, talk: async () => {} }); state = await settle(browser, url);
for (const c of only.length ? only : Object.keys(CASES)) { name = c; console.log(`${c}  (${look})`); try { await CASES[c](); } catch (e) { check("ran to the end", false, e.message); } }
await browser.close(); agent.close(); console.log(failed.length ? `\n${failed.length} not as it should be:\n  ${failed.join("\n  ")}` : "\nall as it should be"); process.exit(failed.length ? 1 : 0);
