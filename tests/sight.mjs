// The camera, tried without a person: films of our own drawn body, first opened as a video, and then given to the browser as if they were its camera.
// It sets what Taal counted beside what is in the film, turns the camera off in every way there is, and writes down every request. It fails if one goes to another site or sends anything.
//   node tests/sight.mjs http://127.0.0.1:3310 [good fast chest shallow lower half front quarter two head swap camera upright stop refused lost cpu notfilm]
// With no names, all of them. The films are made once, from the page /parts/body, so the first time needs `pnpm dev` and ffmpeg. They stay on this computer, in .sight/films.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { chromium } from "playwright";
import { openBrowser } from "./pictures.browser.mjs";

const [url = "http://127.0.0.1:3310", ...some] = process.argv.slice(2), here = new URL(url).host, films = new URL("../.sight/films/", import.meta.url).pathname;
/** What the body does in each film. `pose` changes the deep part of our squat card, `quick` its speed. */
const FILMS = {
  good: { reps: 6 },
  fast: { reps: 8, quick: 2.4 },
  chest: { reps: 5, pose: { root_pitch: 62, hip_bend: 132, knee_bend: 92, ankle_up: 20 } },
  shallow: { reps: 5, pose: { root_pitch: 20, hip_bend: 58, knee_bend: 60, ankle_up: 20, arm_up: 70 } },
  half: { reps: 5, pose: { root_pitch: 10, hip_bend: 30, knee_bend: 32, ankle_up: 12, arm_up: 30 } },
  front: { reps: 3, view: "front" },
  quarter: { reps: 3, view: "three_quarter" },
  two: { reps: 14, cut: ["fast", "good"], how: "[0:v]crop=440:640:100:0[a];[1:v]crop=440:640:100:0[b];[a][b]hstack=shortest=1" },
  // The top of the head is outside the picture, and nothing else.
  head: { reps: 5, cut: ["chest"], how: "[0:v]crop=480:480:80:132" },
  // One on the left for nine seconds, and then at once one on the right.
  swap: { reps: 7, cut: ["good", "good"], how: "[0:v]trim=0:9,setpts=PTS-STARTPTS,pad=880:640:0:0:color=0x111a21[a];[1:v]setpts=PTS-STARTPTS,pad=880:640:240:0:color=0x111a21[b];[a][b]concat" },
};
const CHEST = "Keep your chest up.", LOWER = "Go a little lower.", SIDE = "Turn your side to me.", ONE = "One person at a time, please.", BACK = "Step back, until your head and feet are in the picture.", ANEW = "This may be someone else now, so I count from the start.";
/** What should be seen: the count, the cue that is said (and no other), and whether it says it can't see. */
const TRIES = {
  good: { film: "good", reps: 6 }, fast: { film: "fast", reps: 8 }, chest: { film: "chest", reps: 5, cue: CHEST },
  // Nobody is asked to go lower, unless they or their plan said so.
  shallow: { film: "shallow", reps: 5 }, lower: { film: "shallow", reps: 5, cue: LOWER, deeper: true },
  half: { film: "half", reps: 0 }, front: { film: "front", reps: 0, blind: SIDE }, quarter: { film: "quarter", reps: 0, blind: SIDE }, two: { film: "two", reps: 0, blind: ONE }, head: { film: "head", reps: 0, blind: BACK },
  // Nobody takes over the count of the one before.
  swap: { film: "swap", reps: 6, says: ANEW },
};
const names = some.length ? some : [...Object.keys(TRIES), "camera", "upright", "stop", "refused", "lost", "cpu", "notfilm"], wrong = [];
const check = (ok, what) => { if (!ok) wrong.push(what); return ok ? "ok   " : "WRONG"; };

async function makeFilms() {
  const missing = Object.keys(FILMS).filter((f) => !existsSync(`${films}${f}.mp4`));
  if (!missing.length) return;
  mkdirSync(films, { recursive: true });
  const b = await openBrowser(), p = await b.newPage({ viewport: { width: 1100, height: 1100 } });
  const page = await p.goto(`${url}/parts/body`);
  if (page.status() !== 200) { await b.close(); console.error(`The films of the drawn body are missing (${missing.join(", ")}), and only a development server can make them. Run this once against \`pnpm dev\`.`); process.exit(1); }
  await p.waitForFunction(() => window.bench?.stage?.player, null, { timeout: 90_000 });
  await p.evaluate(async () => { const { stage } = window.bench; stage.live.fresh = () => false; stage.lighting("gym", "day", true); await stage.soon("gym"); });
  for (const name of missing) {
    const { reps, quick = 1, view = "side", pose, cut, how } = FILMS[name];
    if (cut) { execFileSync("ffmpeg", ["-v", "error", "-y", ...cut.flatMap((f) => ["-i", `${films}${f}.mp4`]), "-filter_complex", how, "-an", `${films}${name}.mp4`]); console.log(`made   ${name}.mp4`); continue; }
    await p.evaluate(({ reps, view, pose }) => {
      const { stage, cards } = window.bench, card = structuredClone(cards.find((c) => c.id === "squat"));
      if (pose) for (const m of card.moments) if (m.id === "go_down" || m.id === "bottom") Object.assign(m.pose, pose);
      stage.play(card, { reps }); const pl = stage.player; pl.view = view; pl.start(); stage.U.uRise.value = 9; stage.stale = true;
      // The body waits for us, so each picture is a thirtieth of a second later, however long it takes to draw.
      const step = pl.step.bind(pl), c = document.createElement("canvas"), pen = c.getContext("2d"); pl.step = () => {}; c.width = c.height = 640;
      window.shoot = (quick) => { const shots = []; for (let n = 0; n < 15; n++) { step((1000 / 30) * quick); stage.draw(1 / 30); pen.drawImage(stage.canvas, 0, 0, 640, 640); shots.push(c.toDataURL("image/jpeg", 0.9).slice(23)); } return { shots, done: pl.phase === "done" }; };
    }, { reps, view, pose });
    const ff = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-framerate", "30", "-c:v", "mjpeg", "-i", "-", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", "-movflags", "+faststart", `${films}${name}.mp4`], { stdio: ["pipe", "inherit", "inherit"] });
    for (let after = 0, n = 0; after < 2 && n < 200; n++) { const { shots, done } = await p.evaluate((q) => window.shoot(q), quick); for (const s of shots) ff.stdin.write(Buffer.from(s, "base64")); if (done) after++; }
    ff.stdin.end(); await new Promise((ok) => ff.on("close", ok)); console.log(`made   ${name}.mp4`);
  }
  await b.close();
}

function browserPath() {
  if (existsSync(chromium.executablePath())) return undefined;
  const cache = `${homedir()}/Library/Caches/ms-playwright`, newest = readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d)).sort().at(-1);
  return `${cache}/${newest}/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
}

const requests = [], strange = [];
/** A browser that can't reach any other site, so that a mistake here can't send anything either. Every request, of the page and of its worker, is written down, and by Chrome itself too. */
async function open({ film, upright, before } = {}) {
  const log = `${films}net.json`; rmSync(log, { force: true });
  const args = ["--use-angle=metal", "--enable-gpu", `--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE ${new URL(url).hostname}`, `--log-net-log=${log}`, "--net-log-capture-mode=Everything", "--disable-component-update", "--disable-background-networking"];
  if (film) {
    // The camera of a laptop gives a wide picture, and that of a standing phone a high one. Both keep the whole body.
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", `${films}${film}.mp4`, "-vf", upright ? "crop=480:640:80:0" : "scale=480:480,pad=640:480:80:0:color=0x111a21", "-q:v", "3", "-an", `${films}${film}.mjpeg`]);
    args.push("--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${films}${film}.mjpeg`, "--use-fake-ui-for-media-stream");
  }
  const b = await chromium.launch({ executablePath: browserPath(), args }), c = await b.newContext({ viewport: { width: 1440, height: 810 }, serviceWorkers: "block" });
  c.on("request", (r) => { requests.push(r); if (/^(https?|wss?):/.test(r.url()) && new URL(r.url()).host !== here) strange.push(`${r.method()} ${r.url()}`); else if (r.method() !== "GET") strange.push(`${r.method()} ${r.url()}`); });
  const p = await c.newPage(); p.on("pageerror", (e) => wrong.push(`the page broke: ${e.message}`));
  await p.addInitScript(() => {
    localStorage.setItem("taal.language", "en"); window.heard = []; window.streams = [];
    const ask = navigator.mediaDevices?.getUserMedia.bind(navigator.mediaDevices); if (ask) navigator.mediaDevices.getUserMedia = async (o) => { if (window.wait) await new Promise((ok) => setTimeout(ok, window.wait)); const s = await ask(o); window.streams.push(s); return s; };
    setInterval(() => { const line = document.querySelector("[role=status]")?.innerText.replace(/\s+/g, " ").trim(); if (line !== undefined && line !== window.heard.at(-1)?.line) window.heard.push({ at: performance.now(), line }); }, 40);
  });
  if (before) await p.addInitScript(before);
  await p.goto(`${url}/sight`); await p.getByRole("button", { name: "Let Taal watch" }).waitFor(); await p.waitForTimeout(800);
  const close = async () => { await b.close(); fromChrome(log); if (film) rmSync(`${films}${film}.mjpeg`, { force: true }); };
  return { p, c, close };
}
/** Chrome's own list, which also has what a page's tools could miss. */
let chromeSaw = 0; const engine = new Set();
function fromChrome(log) {
  const { constants, events } = JSON.parse(readFileSync(log, "utf8").replace(/,\s*$/, "]}")), start = constants.logEventTypes.URL_REQUEST_START_JOB;
  for (const { type, params } of events) if (type === start && params?.url && /^(https?|wss?):/.test(params.url)) {
    chromeSaw++;
    if (/\/sight\/.*\.(wasm|task|mjs|js)$/.test(params.url)) engine.add(params.url.split("/").at(-1));
    if (new URL(params.url).host !== here || params.method !== "GET") strange.push(`Chrome: ${params.method} ${params.url}`);
  }
  rmSync(log, { force: true });
}

const heard = (p) => p.evaluate(() => window.heard);
const count = async (p) => Number((await p.evaluate(() => [...window.heard].reverse().map((h) => h.line.match(/Squats: (\d+)/)?.[1]).find(Boolean))) ?? 0);
const lights = (p) => p.evaluate(() => window.streams.flatMap((s) => s.getTracks()).map((t) => t.readyState).join(" ") || "none");
const pace = async (p) => { if (!(await p.locator("details[open]").count())) await p.locator("summary").click(); await p.waitForTimeout(700); const [n, ms, refused] = (await p.locator("dd").allInnerTexts()).map(parseFloat); return { n, ms, refused }; };
const seen = (p, ms = 60_000) => p.waitForFunction(() => window.heard.some((h) => h.line && !/Getting ready|asking/.test(h.line)), null, { timeout: ms });

async function asFilm(name, { film, reps, cue, blind, says: more, deeper }, before) {
  const { p, close } = await open({ before });
  if (deeper) await p.getByRole("button", { name: "Also tell me to go lower" }).click();
  const from = Date.now(); await p.locator("input[type=file]").setInputFiles(`${films}${film}.mp4`);
  await seen(p); const ready = Date.now() - from; await p.waitForTimeout(3_000); const speed = await pace(p);
  await p.getByRole("button", { name: "Watch again" }).waitFor({ timeout: 90_000 }).catch(async () => { throw new Error(`the film never came to its end. The page says: ${(await p.locator("main").innerText()).replace(/\s+/g, " ").slice(0, 160)}`); });
  const lines = (await heard(p)).map((h) => h.line), got = Number((await p.locator("h1").innerText()).match(/\d+/)?.[0]), cues = [CHEST, LOWER].filter((c) => lines.some((l) => l.includes(c))), line = blind ?? more, says = !line || lines.some((l) => l.includes(line));
  const right = got === reps && cues.join() === (cue ? [cue] : []).join() && says;
  console.log(`${check(right, `${name}: counted ${got} of ${reps}, said "${cues.join(" ")}"${says ? "" : `, never "${line}"`}`)}  ${name.padEnd(8)} in the film ${FILMS[film].reps}, should count ${reps}, counted ${got}. Said: ${cues.join(" ") || (line && says ? line : "nothing")}  Ready after ${(ready / 1000).toFixed(1)} s, ${speed.n} pictures a second, ${speed.ms} ms each.`);
  await close();
}

const MORE = {
  /** As the camera, and long enough for the finder to try to report its use, which it does after a minute. */
  async camera() {
    const { p, close } = await open({ film: "fast" }), before = await lights(p);
    const from = Date.now(); await p.getByRole("button", { name: "Let Taal watch" }).click(); await seen(p); const ready = Date.now() - from;
    await p.waitForTimeout(75_000); const got = await count(p), speed = await pace(p), on = await lights(p), sign = await p.getByText("Camera is on").count();
    await p.getByRole("button", { name: "Stop watching" }).click(); await p.waitForTimeout(500); const off = await lights(p), left = await p.evaluate(() => document.querySelector("main video").srcObject === null);
    console.log(`${check(before === "none" && on === "live" && sign === 1 && got >= 12, `camera: before the tap ${before}, then ${on}, counted ${got}`)}  camera   nothing before the tap, then on with its sign, counted ${got} in 75 s from a film that starts again and again. Ready after ${(ready / 1000).toFixed(1)} s, ${speed.n} pictures a second, ${speed.ms} ms each.`);
    console.log(`${check(speed.refused > 0, "camera: the finder never tried to report, so shutting it in is not proven")}  camera   the finder tried to report its use ${speed.refused} time(s), and was stopped inside the worker.`);
    console.log(`${check(off === "ended" && left, `camera: after Stop it was ${off}`)}  camera   off half a second after Stop.`);
    await close();
  },
  /** A phone standing up. The browser must not cut its picture to another shape, or the head and the feet are gone. */
  async upright() {
    const { p, close } = await open({ film: "chest", upright: true });
    await p.getByRole("button", { name: "Let Taal watch" }).click(); await seen(p); await p.waitForTimeout(22_000);
    const size = await p.evaluate(() => { const v = document.querySelector("main video"); return `${v.videoWidth}x${v.videoHeight}`; }), got = await count(p), cue = (await heard(p)).some((h) => h.line.includes(CHEST));
    console.log(`${check(size === "480x640" && got >= 2 && cue, `upright: the picture was ${size}, counted ${got}, cue ${cue}`)}  upright  the camera of a standing phone comes whole, ${size}. Counted ${got} in 22 s${cue ? `, and said: ${CHEST}` : ""}`);
    await close();
  },
  /** A hidden page, leaving, and a tap on Stop while the browser is still asking. */
  async stop() {
    for (const [how, does] of Object.entries({
      "page hidden": (p) => p.evaluate(() => { Object.defineProperty(document, "hidden", { get: () => true }); document.dispatchEvent(new Event("visibilitychange")); }),
      "another page of Taal": (p) => p.locator("header a").first().click(),
      "while asking": null,
    })) {
      const { p, close } = await open({ film: "fast" });
      if (!does) await p.evaluate(() => { window.wait = 1_500; });
      await p.getByRole("button", { name: "Let Taal watch" }).click();
      if (does) { await seen(p); await does(p); await p.waitForTimeout(1_500); } else { await p.waitForTimeout(300); await p.getByRole("button", { name: "Stop watching" }).click(); await p.waitForTimeout(2_500); }
      const off = await lights(p); console.log(`${check(off === "ended", `stop, ${how}: the camera was ${off}`)}  stop     ${how}: the camera is off.`);
      await close();
    }
  },
  async refused() {
    const { p, close } = await open(); await p.getByRole("button", { name: "Let Taal watch" }).click();
    const said = await p.getByRole("alert").filter({ hasText: /camera/i }).first().innerText({ timeout: 10_000 }).catch(() => ""); console.log(`${check(/isn’t allowed|No camera/.test(said), `refused: it said "${said}"`)}  refused  without leave it says: ${said}`);
    await close();
  },
  /** The signal goes while the engine is on its way. That isn't the browser's fault, and it says so. */
  async lost() {
    const { p, c, close } = await open(); await c.route(/\/sight\/.*(\.wasm|NOTICE\.txt)$/, (r) => r.abort());
    await p.locator("input[type=file]").setInputFiles(`${films}fast.mp4`);
    const said = await p.getByRole("alert").filter({ hasText: /Taal/ }).first().innerText({ timeout: 30_000 }).catch(() => ""); console.log(`${check(/Check the signal/.test(said), `lost: it said "${said}"`)}  lost     without a signal it says: ${said}`);
    await close();
  },
  /** A file that isn't a video. That is no fault of this browser or its camera, so both ways to begin stay. */
  async notfilm() {
    const { p, close } = await open();
    for (const [name, mimeType] of [["notes.mp4", "video/mp4"], ["notes.txt", "text/plain"]]) {
      await p.locator("input[type=file]").setInputFiles({ name, mimeType, buffer: Buffer.from("This is not a video.") });
      const said = await p.getByRole("alert").filter({ hasText: /file/ }).first().innerText({ timeout: 30_000 }).catch(() => ""), both = (await p.getByRole("button", { name: "Let Taal watch" }).count()) + (await p.locator("input[type=file]").count());
      console.log(`${check(/can’t be played/.test(said) && both === 2, `notfilm: ${name} said "${said}", with ${both} of the 2 ways to begin`)}  notfilm  ${name}: ${said}`);
    }
    await p.locator("input[type=file]").setInputFiles(`${films}fast.mp4`); await seen(p); console.log(`${check(await p.getByRole("button", { name: "Stop watching" }).count(), "notfilm: a real film after it didn't begin")}  notfilm  and a real film after it begins.`);
    await close();
  },
  /** As if the graphics chip had failed, so that the second worker and the processor are used. */
  cpu: () => asFilm("cpu", TRIES.fast, () => { const Real = Worker; window.Worker = class extends Real { postMessage(m, give) { if (m?.chip === "GPU") setTimeout(() => this.dispatchEvent(new MessageEvent("message", { data: { is: "failed", why: "unsupported" } }))); else super.postMessage(m, give); } }; }),
};

await makeFilms();
for (const name of names) await (MORE[name] ? MORE[name]() : asFilm(name, TRIES[name])).catch((e) => { wrong.push(`${name}: ${e.message.split("\n")[0]}`); console.log(`WRONG  ${name}: ${e.message.split("\n")[0]}`); });
const files = [...engine].sort(), whole = files.some((f) => f.endsWith(".wasm")) && files.some((f) => f.endsWith(".task"));
console.log(`${check(whole, "the list of requests doesn't have the worker's own, so it proves nothing")}  requests ${requests.length} seen by the page's tools, ${chromeSaw} by Chrome itself, the worker's among them (${files.join(", ")}).`);
console.log(`${check(!strange.length, `requests that should not be: ${[...new Set(strange)].slice(0, 5).join(", ")}`)}  requests ${strange.length} to another site or sending anything.`);
console.log("\nThe body in these films is drawn. No real person has been in front of this camera.");
if (wrong.length) { console.error(`\n${wrong.length} wrong:\n- ${wrong.join("\n- ")}`); process.exit(1); }
