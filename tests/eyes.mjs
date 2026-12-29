// The camera inside a squat lesson, tried without a person: a film of our own drawn body is given to the browser as if it were its camera.
// What it looks at: nothing opens before the tap, the coach stops saying "I can't see you", a dropped chest is said once it is seen, danger words win and turn the camera off, and no picture leaves.
//   node tests/eyes.mjs http://127.0.0.1:3310 [lesson workout moves danger refused small] [--pictures <folder>]
// The films are made by tests/sight.mjs, which has to have run once. Those of the movements beside the squat are made by tests/films.mjs, and `moves` needs the switch NEXT_PUBLIC_TAAL_WATCH.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { chromium } from "playwright";
import { settle, startTapping } from "./pictures.browser.mjs";

const args = process.argv.slice(2), at = args.indexOf("--pictures"), shots = at < 0 ? null : args.splice(at, 2)[1], [url = "http://127.0.0.1:3310", ...some] = args;
const camera = JSON.parse(readFileSync(new URL("../content/words/new/camera.json", import.meta.url), "utf8"));
const films = new URL("../.sight/films/", import.meta.url).pathname, wrong = [];
if (!existsSync(`${films}chest.mp4`)) { console.error("The films are missing. Run tests/sight.mjs once first."); process.exit(1); }
const check = (ok, what) => { console.log(`${ok ? "ok   " : "WRONG"} ${what}`); if (!ok) wrong.push(what); };
const browserPath = () => { if (existsSync(chromium.executablePath())) return undefined; const cache = `${homedir()}/Library/Caches/ms-playwright`, newest = readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d)).sort().at(-1); return `${cache}/${newest}/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`; };
const index = await fetch(`${url}/lines/en/index.json`).then((r) => r.json()), wordsOf = Object.fromEntries(Object.entries(index).map(([w, f]) => [f, w]));

/** `film`: what the camera sees. Without one the browser says no. */
async function lesson(film, size = { width: 1440, height: 810 }, language = "en", path = "/try") {
  const upright = size.width < size.height, launch = ["--use-angle=metal", "--enable-gpu", `--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE ${new URL(url).hostname}`, "--disable-component-update", "--disable-background-networking", "--autoplay-policy=no-user-gesture-required"];
  if (film) {
    // Somebody on the floor is wide, and a phone that stands up sees all of them only from further away.
    const move = film.includes("/"), out = `${films}${film.replace("/", "-")}-${upright ? "high" : "wide"}.mjpeg`;
    if (!existsSync(out)) execFileSync("ffmpeg", ["-v", "error", "-y", "-i", move ? `${films}../moves/${film}.mp4` : `${films}${film}.mp4`, "-vf", !upright ? "scale=480:480,pad=640:480:80:0:color=0x111a21" : move ? "scale=480:480,pad=480:640:0:80:color=0x111a21" : "crop=480:640:80:0", "-q:v", "3", "-an", out]);
    launch.push("--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${out}`, "--use-fake-ui-for-media-stream");
  }
  const b = await chromium.launch({ executablePath: browserPath(), args: launch }), c = await b.newContext({ viewport: size, colorScheme: "dark", ...(path !== "/try" && { storageState: await settle(b, url) }) }), p = await c.newPage(), sent = [], away = [];
  await c.addInitScript((l) => localStorage.setItem("taal.language", l), language);
  await c.addInitScript(() => { window.asks = []; const m = navigator.mediaDevices, was = m.getUserMedia.bind(m); m.getUserMedia = async (w) => { const mine = { video: Boolean(w.video), audio: Boolean(w.audio), track: null }; window.asks.push(mine); const s = await was(w); mine.track = s.getTracks()[0]; return s; }; });
  // Lines are fetched ahead, so a request says nothing about what is heard. Each sound is followed from its file to the moment it is played.
  await c.addInitScript(() => {
    window.told = []; window.played = []; let last = ""; setInterval(() => { const t = document.querySelector("[role=dialog] [class*=reply]")?.textContent ?? ""; if (t !== last) { last = t; if (t) window.told.push(t); } }, 60);
    const read = Response.prototype.arrayBuffer, from = new WeakMap(), decode = BaseAudioContext.prototype.decodeAudioData, start = AudioBufferSourceNode.prototype.start;
    Response.prototype.arrayBuffer = async function () { const b = await read.call(this); from.set(b, this.url); return b; };
    BaseAudioContext.prototype.decodeAudioData = async function (b, ...a) { const url = from.get(b), out = await decode.call(this, b, ...a); from.set(out, url); return out; };
    AudioBufferSourceNode.prototype.start = function (...a) { const f = from.get(this.buffer); if (f) window.played.push({ file: f.split("/").at(-1), set: Boolean(document.querySelector("[class*=count] b, [class*=beat] b")) }); return start.apply(this, a); };
  });
  c.on("request", (r) => { const u = new URL(r.url()); if (/^https?:/.test(u.protocol) && u.host !== new URL(url).host) away.push(r.url()); if (r.method() !== "GET") sent.push({ path: u.pathname, body: r.postDataBuffer()?.length ?? 0, text: r.postData()?.slice(0, 6000) ?? "" }); });
  p.on("pageerror", (e) => check(false, `an error on the page: ${e.message.slice(0, 160)}`));
  await p.goto(`${url}${path}`);
  // A built app has its offline helper in charge from the second visit on, and the camera has to start with it there: on 28 December it didn't, and this test hadn't looked, because it kept the helper away.
  if (await p.evaluate(() => Promise.race([navigator.serviceWorker.ready.then(() => true), new Promise((ok) => setTimeout(() => ok(false), 4000))]))) { await p.reload(); check(await p.evaluate(() => Boolean(navigator.serviceWorker.controller)), "the offline helper is in charge"); }
  return { b, p, sent, away, played: () => p.evaluate(() => window.played).then((all) => all.map((x) => ({ words: wordsOf[x.file], set: x.set }))), chip: (name) => p.getByRole("button", { name, exact: true }), asked: () => p.evaluate(() => window.asks.map((a) => ({ video: a.video, audio: a.audio, state: a.track?.readyState ?? "none" }))), told: () => p.evaluate(() => window.told), async start() { await this.chip("I’d rather type").click().catch(() => {}); await this.chip("None of these").click(); await p.getByText("Speaking", { exact: true }).waitFor(); }, picture: async (name) => { if (shots) await p.screenshot({ path: `${shots}/${name}-${size.width}x${size.height}-${language}.png` }); } };
}
/** The big number of a set: beside the body, or with the switch "flows" over the coach's words. */
const COUNT = "[class*=count] b, [class*=beat] b";
const eyes = (l) => l.p.locator("aside[style*='--shape']"), until = async (f, seconds) => { for (let t = 0; t < seconds * 5; t++) { if (await f()) return true; await new Promise((ok) => setTimeout(ok, 200)); } return false; };

const CASES = {
  async lesson() {
    for (const size of [{ width: 1440, height: 810 }, { width: 390, height: 844 }]) {
      const l = await lesson("chest", size), on = `${size.width} wide:`; await l.start();
      check((await l.asked()).every((a) => !a.video), `${on} no camera is asked for before the tap`);
      await l.chip("Let Taal watch").click(); await l.picture("asking");
      check(await until(async () => /Stand still|I can see you|Squats|chest/.test(await eyes(l).innerText()), 25), `${on} it watches: "${(await eyes(l).innerText()).replace(/\s+/g, " ").slice(0, 90)}"`);
      await l.picture("found"); const before = (await l.told()).length;
      check(await until(async () => /^Now you/.test((await l.told()).at(-1) ?? "") || (await l.p.locator(COUNT).count()) > 0, 60), `${on} the lesson goes on to the set`); await l.p.locator(COUNT).first().waitFor();
      check(await until(async () => (await l.played()).some((x) => x.words === "Keep your chest up." && x.set), 40), `${on} "Keep your chest up." is played during the set`); await l.picture("cue");
      check(await l.p.locator(COUNT).count() > 0, `${on} and the count goes on beside it`);
      check((await l.played()).length > 5 && !(await l.told()).slice(before).some((t) => /can.t see you/.test(t)), `${on} the coach no longer says that it can't see them`);
      await l.p.getByRole("textbox").fill("am I doing it right"); await l.p.keyboard.press("Enter"); await until(async () => l.sent.some((s) => s.path === "/api/turn"), 8);
      const turn = l.sent.find((s) => s.path === "/api/turn"), ask = turn ? /\{"language".*\}/s.exec(turn.text)?.[0] : null;
      check(/"eyes":\{"reps":\d+,"cue":("chest"|"lower"|null),"clear":(true|false)\}/.test(ask ?? ""), `${on} our server is told only this: ${/"eyes":\{[^}]*\}/.exec(ask ?? "")?.[0]}`);
      await l.chip("Stop watching").click(); check(await until(async () => (await l.asked()).filter((a) => a.video).every((a) => a.state === "ended"), 3), `${on} the camera is off after "Stop watching"`); 
      // With the switch "flows" a running set has as few buttons as it can, and this one isn't among them until the set is over.
      check(await l.chip("Let Taal watch").isVisible() || (await l.p.locator("[class*=beat] b").count()) > 0, `${on} and it can be switched on again`);
      check(l.away.length === 0 && l.sent.every((s) => s.body < 20_000 && s.path === "/api/turn"), `${on} nothing went to another site, and nothing as large as a picture was sent (${l.sent.map((s) => `${s.path} ${s.body}`).join(", ")})`);
      await l.b.close();
    }
  },
  /** A real workout: more than one set, a rest between them, and the end. */
  async workout() {
    const l = await lesson("chest", { width: 390, height: 844 }, "en", "/move/now?do=squat"), n = () => l.p.locator("div:has(> i[class*=squares]) > span").first().innerText({ timeout: 1000 }).catch(() => ""); await startTapping(l.p); await l.chip("Let Taal watch").click({ timeout: 20_000 });
    check(await until(async () => /Set 1/i.test(await n()) && (await l.played()).some((x) => x.words === "Keep your chest up." && x.set), 90), `in a workout the correction is played in ${await n()}`); await l.picture("workout");
    await l.p.getByRole("button", { name: /^(I’m done|Set done)$/ }).first().click({ timeout: 3000 }).catch(() => {}); check(await until(async () => /Set 2/i.test(await n()), 100), "it goes on through the rest into the next set"); await l.p.waitForTimeout(700);
    const own = Number(/Squats: (\d+)/.exec(await eyes(l).innerText())?.[1] ?? 0); check(own <= 1, `the camera's count begins again with the set (${own})`); check((await l.asked()).filter((a) => a.video).length === 1, "with one camera, opened once");
    // With the switch "flows" stopping holds the set first, and the end is a tap of its own.
    const old = l.chip("Done"); if (await old.count()) await old.click(); else { await l.chip("Stop").click(); await l.chip("End for today").click(); }
    check(await until(async () => (await l.asked()).filter((a) => a.video).every((a) => a.state === "ended"), 4), "the camera is off when the workout is closed"); await l.b.close();
  },
  /** Movements beside the squat: one for the arms, one watched from the front, one on the floor and two quick ones. Each film has a mistake in it that is put right, on the screen and aloud. */
  async moves() {
    const cards = await fetch(`${url}/api/cards/en`).then((r) => r.json()), tries = [["biceps_curl", "elbows_forward"], ["side_raise", "too_high"], ["push_up", "hips_sag"], ["high_knees", "leans_back"], ["jumping_jack", "arms_half", "Reach up over your head."]];
    const one = async ([id, mistake, own], i) => {
      const card = cards.find((c) => c.id === id), fix = own ?? card.mistakes.find((m) => m.id === mistake).fix, size = i % 2 ? { width: 390, height: 844 } : { width: 1440, height: 810 }, l = await lesson(`${id}/fault_${mistake}`, size, "en", `/move/now?do=${id}`), seen = async () => (await eyes(l).innerText({ timeout: 1000 }).catch(() => "")).replace(/\s+/g, " "), n = async () => Number(new RegExp(`(?:${card.names.en}|Counted): (\\d+)`, "i").exec(await seen())?.[1] ?? 0);
      await startTapping(l.p); check((await l.asked()).every((a) => !a.video), `${id}: no camera before the tap`); await l.chip("Let Taal watch").click({ timeout: 20_000 }); await l.p.waitForTimeout(2500); await l.picture(`${id}-stand`);
      let most = 0; const words = []; const both = await until(async () => { most = Math.max(most, await n()); const t = await seen(); if (t.includes(fix) && !words.length) { words.push(t); await l.picture(`${id}-cue`); } return most >= 2 && words.length > 0; }, 110);
      check(both, `${id}: in a workout it counts (${most}), and shows "${fix}"${both ? "" : `. The page says: ${await seen()}`}`);
      // Nothing was counted, so there is nothing more to learn here. The workout goes on without the camera and is over by now, with no box to type in.
      if (!both) return l.b.close();
      // In a rest nobody is corrected. If the film's mistake came just then, the next set shows it.
      check(await until(async () => { await l.chip("I’m ready").click({ timeout: 200 }).catch(() => {}); return (await l.played()).some((x) => x.words === fix && x.set); }, 100), `${id}: and in a set the coach says it aloud, from its recording`);
      check(l.away.length === 0 && l.sent.every((s) => s.body < 20_000), `${id}: nothing went to another site, and nothing as large as a picture was sent (${l.sent.map((s) => `${s.path} ${s.body}`).join(", ")})`);
      await l.p.getByRole("textbox").first().fill("my chest hurts").catch(() => {}); await l.p.keyboard.press("Enter"); const danger = await l.p.locator("[data-danger]").first().waitFor({ timeout: 6000 }).then(() => true, () => false);
      check(danger && await until(async () => (await l.asked()).filter((a) => a.video).every((a) => a.state === "ended"), 4), `${id}: a danger word turns the camera off`); await l.picture(`${id}-danger`); await l.b.close();
    };
    await Promise.all([tries.slice(0, 2), tries.slice(2)].map(async (two, k) => { for (const [i, t] of two.entries()) await one(t, k + i).catch((e) => check(false, `${t[0]}: ${e.message.slice(0, 300)}`)); }));
  },
  /** The longest words on the smallest phone. Only the picture is looked at, and that nothing is wider than the screen. */
  async small() {
    for (const language of ["ta", "ml"]) {
      const l = await lesson("chest", { width: 360, height: 640 }, language); await l.p.locator("section button").first().waitFor(); await l.p.waitForTimeout(3000);
      await l.p.locator("section[class*=ask] button").first().click(); const watch = (k) => camera[k][language]; await l.chip(watch("camera.start")).click({ timeout: 15_000 }); await l.p.waitForTimeout(4000); await l.picture("found"); await l.p.waitForTimeout(6000); await l.picture("cue");
      check(await l.p.evaluate(() => { const e = document.querySelector("aside[style*='--shape']").getBoundingClientRect(), s = document.querySelector("[role=dialog] [class*=state]").getBoundingClientRect(); return e.bottom <= s.top + 1 && e.top >= 0; }), `${language}: the camera's strip leaves the coach's words free`); check(await l.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${language}: nothing is wider than a small phone`); check(await l.chip(watch("camera.stop")).isVisible(), `${language}: "${watch("camera.stop")}" can be seen`); await l.b.close();
    }
  },
  async danger() {
    const l = await lesson("chest"); await l.start(); await l.chip("Let Taal watch").click(); await until(async () => /Stand still|I can see you|Squats|chest/.test(await eyes(l).innerText()), 25);
    await l.p.getByRole("textbox").fill("my chest hurts"); await l.p.keyboard.press("Enter"); await l.p.locator("[role=dialog][data-danger]").waitFor({ timeout: 5000 }); await l.p.waitForTimeout(400);
    check((await l.asked()).filter((a) => a.video).every((a) => a.state === "ended"), "a danger word turns the camera off"); check((await eyes(l).count()) === 0 && !(await l.chip("Let Taal watch").count()), "and nothing of it is left on the page"); const n = (await l.played()).length; await l.p.waitForTimeout(6000);
    check((await l.played()).length === n && await l.p.locator("[role=dialog][data-danger]").count() === 1, "and the danger words stay, with nothing of the camera's played over them"); await l.picture("danger"); await l.b.close();
  },
  async refused() {
    const l = await lesson(null); await l.start(); await l.chip("Let Taal watch").click(); check(await until(async () => /isn’t allowed|No camera/.test(await eyes(l).innerText()), 8), `without a camera it says so: "${(await eyes(l).innerText()).slice(0, 80)}"`); await l.picture("refused");
    const n = (await l.told()).length; check(await until(async () => (await l.told()).length > n + 1, 25), "and the lesson goes on"); check(await until(async () => !(await eyes(l).isVisible()), 12), "and the notice goes away by itself"); await l.b.close();
  },
};
await Promise.all((some.length ? some : Object.keys(CASES)).map((n) => CASES[n]().catch((e) => check(false, `${n}: ${e.message.slice(0, 300)}`))));
console.log(wrong.length ? `\n${wrong.length} wrong` : "\nall right"); process.exit(wrong.length ? 1 : 0);
