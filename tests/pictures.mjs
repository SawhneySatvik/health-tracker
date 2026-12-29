// Draws every screen in four sizes, day and night, into tests/pictures (not in git), and checks each one as it goes:
// nothing scrolls sideways, no script fails, text has a contrast of 4.5 at least, nothing is cut off or on top of something else.
//
//   pnpm pictures                 everything
//   pnpm pictures home 390 day    only names with all of these words in them
//   pnpm pictures --moving        with the films running, a little slower and never the same twice
//   pnpm pictures --url http://localhost:3310
//
// It uses the server at --url if one is running there, or starts one and stops it afterwards.
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { openBrowser, settle, windowFor } from "./pictures.browser.mjs";
import { checks } from "./pictures.checks.mjs";

const args = process.argv.slice(2), moving = args.includes("--moving"), at = args.indexOf("--url");
const url = at >= 0 ? args.splice(at, 2)[1] : "http://localhost:3310", words = args.filter((a) => !a.startsWith("--"));
const out = new URL("./pictures/", import.meta.url).pathname;

const SIZES = [[360, 640], [390, 844], [1280, 720], [1440, 900]], LIGHTS = ["night", "day"];
const STATES = ["empty", "loading", "offline", "error", "no_microphone", "gentle"];

// ---- what to draw: a page, and what to do on it before each picture
const scene = (n) => `(() => { const t = document.querySelector("[data-first]"); scrollTo({ top: ${n} * (t.offsetHeight - innerHeight) / 5, behavior: "instant" }); })()`;
/** Waits up to 6 s for the button: an answer is saved before the next question comes. */
const press = (label) => `for (let n = 0; n < 60; n++) { const b = [...document.querySelectorAll("button")].find((b) => (b.ariaLabel ?? b.textContent).trim().toLowerCase() === ${JSON.stringify(label.toLowerCase())} && !b.disabled); if (b) { b.click(); break; } if (n === 59) throw new Error("no button called " + ${JSON.stringify(label)}); await new Promise((r) => setTimeout(r, 100)); }`;
/** On a small screen "None of these" only stands there once the last health question has been seen, so this reads on as a person does. */
const rest = `for (let n = 0; n < 8; n++) { const b = [...document.querySelectorAll("main button")].find((b) => b.textContent.trim() === "Read the rest"); if (!b) break; b.click(); await new Promise((r) => setTimeout(r, 700)); }`;
const follow = (label) => `[...document.querySelectorAll("a")].find((a) => (a.ariaLabel ?? a.textContent).trim() === ${JSON.stringify(label)}).click()`;
const today = `document.querySelector("#today").scrollIntoView({ behavior: "instant" })`;
const typed = (text) => `(() => { const i = document.querySelector("[role=dialog] input"); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(i, ${JSON.stringify(text)}); i.dispatchEvent(new Event("input", { bubbles: true })); setTimeout(() => i.form.requestSubmit(), 50); })()`;
/** Every question of the setup, answered. The first half of each pair is the picture before its answer. */
const tick = (label) => `[...document.querySelectorAll("button, label")].find((b) => b.textContent.trim().startsWith(${JSON.stringify(label)})).click()`;
const fill = (n, text) => `(() => { const i = document.querySelectorAll("#words input:not([type=checkbox]):not([type=radio])")[${n}]; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(i, ${JSON.stringify(text)}); i.dispatchEvent(new Event("input", { bubbles: true })); })()`;
const inTurn = (...all) => all.join("; await new Promise((r) => setTimeout(r, 160)); ");
const SETUP = [
  ["goal", ""], ["time", inTurn(tick("To get stronger"), press("Next")), 900], ["place", inTurn(tick("4"), tick("20"), press("Next")), 1100], ["food", inTurn(tick("At home"), tick("Dumbbells"), press("Next")), 1100],
  ["health", inTurn(tick("Vegetarian"), press("Next")), 900], ["active", inTurn(rest, press("None of these")), 900], ["medicines", inTurn(tick("Yes, mostly"), press("Next")), 900], ["name", press("No medicines"), 900],
  ["body", inTurn(fill(0, "Asha"), fill(1, "1994"), press("Next")), 1200], ["week", press("Next"), 1600],
];
const row = (n) => `for (let t = 0; t < 60; t++) { const b = document.querySelectorAll("#words li button")[${n}]; if (b) { b.click(); break; } if (t === 59) throw new Error("no row ${n}"); await new Promise((ok) => setTimeout(ok, 250)); }`;
const first = ["squat", "ask", "lunch", "mind", "sleep", "rhythm"].map((name, n) => [name, n ? scene(n) : ""]);
const WALKS = [
  { name: "first", path: "/", steps: first },
  { name: "first-hindi", path: "/", hindi: true, steps: first },
  ...STATES.map((s) => ({ name: `first-${s}`, path: `/?state=${s}`, steps: [["", ""]] })),
  { name: "home", path: "/home", steps: [["move", ""], ["food", press("Food")], ["mind", press("Mind")], ["health", press("Health")], ["today", today]] },
  { name: "home-hindi", path: "/home", hindi: true, steps: [["move", ""], ["health", press("सेहत")], ["today", today]] },
  { name: "home-why", path: "/home", steps: [["", press("Why this?"), 500]] },
  ...STATES.map((s) => ({ name: `home-${s}`, path: `/home?state=${s}`, steps: [["", ""], ["today", today]] })),
  { name: "coach", path: "/home", own: true, steps: [["talk", press("Talk to the coach"), 13500], ["danger", typed("I have chest pain and I can't breathe"), 900]] },
  { name: "coach-typing", path: "/home?state=no_microphone", steps: [["", press("Type to the coach"), 900]] },
  // from page to page without loading again, as people do it
  { name: "walk", path: "/", own: true, steps: [["account", follow("Sign in"), 1600], ["home", follow("Taal"), 1600], ["progress", follow("Progress"), 1600], ["back", follow("Taal"), 1600], ["you", follow("You"), 1600]] },
  { name: "progress", path: "/progress", steps: [["", ""]] },
  { name: "you", path: "/you", steps: [["", ""]] },
  { name: "try", path: "/try", steps: [["", ""]] },
  { name: "try-hindi", path: "/try", hindi: true, steps: [["", ""]] },
  { name: "setup", path: "/setup", steps: SETUP },
  // someone who has answered the questions, on the first day
  ...[["own", false], ["own-hindi", true]].flatMap(([own, hindi]) => [
    { name: `${own}-home`, path: "/home", steps: [["", ""], ["today", today]] },
    { name: `${own}-week`, path: "/week", steps: [["", ""], ["open", row(1), 700]] },
    { name: `${own}-library`, path: "/move", steps: [["", ""], ["open", row(3), 700]] },
    { name: `${own}-workout`, path: "/move/now", steps: [["", ""]] },
    { name: `${own}-progress`, path: "/progress", steps: [["", ""]] },
    { name: `${own}-you`, path: "/you", steps: [["", ""]] },
    { name: `${own}-doctor`, path: "/doctor", steps: [["", ""]] },
    { name: `${own}-meals`, path: "/meals", steps: [["", ""], ["made", press(hindi ? "मेरा हफ़्ता बनाइए" : "Make my week"), 1500]] },
    { name: `${own}-plate`, path: "/plate", steps: [["", ""]] },
    { name: `${own}-pain`, path: "/pain", steps: [["", "", 0], ["knee", press(hindi ? "घुटना" : "knee"), 1200]] },
    { name: `${own}-calm`, path: "/calm", steps: [["", ""]] },
    { name: `${own}-catchup`, path: "/home?catchup", steps: [["", ""], ["type", press(hindi ? "लिखकर बताएँ" : "Type it instead"), 700]] },
    { name: `${own}-account`, path: "/account", steps: [["", "", 900]] },
    { name: `${own}-voice`, path: "/account/voice", steps: [["", "", 900]] },
    { name: `${own}-evening`, path: "/evening", steps: [["", "", 900]] },
  ].map((w) => ({ ...w, own: true, hindi }))),
  { name: "credits", path: "/credits", steps: [["", ""]] },
  { name: "credits-hindi", path: "/credits", hindi: true, steps: [["", ""]] },
  ...["features", "safety", "privacy", "about"].flatMap((n) => [{ name: n, path: `/${n}`, steps: [["", ""]] }, { name: `${n}-hindi`, path: `/${n}`, hindi: true, steps: [["", ""]] }]),
  { name: "missing", path: "/not-a-page", steps: [["", ""]] },
  { name: "parts", path: "/parts", steps: [["", ""]] },
];

// ---- the server
const answers = () => fetch(url, { signal: AbortSignal.timeout(20000) }).then(() => true, () => false);
let server = null;
if (!(await answers())) {
  server = spawn("node_modules/.bin/next", ["dev", "-p", new URL(url).port || "80"], { stdio: "ignore" });
  for (let i = 0; i < 40 && !(await answers()); i++) await new Promise((done) => setTimeout(done, 500));
}

mkdirSync(out, { recursive: true });
const browser = await openBrowser();
const started = Date.now(), wrong = [];
let drawn = 0;

const settled = WALKS.some((w) => w.own && w.steps.some(([step]) => words.every((x) => /^(\d+|\d+x\d+|day|night)$/.test(x) || `${w.name}-${step}`.includes(x)))) ? await settle(browser, url) : undefined;

async function walk({ name, path, hindi, own, steps }, [width, height], light) {
  const wanted = steps.map(([step]) => [name, step, `${width}x${height}`, light].filter(Boolean).join("-"));
  if (!wanted.some(chosen)) return;
  const phone = width < 760;
  const context = await windowFor(browser, url, { storageState: own ? settled : undefined, viewport: { width, height }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone, colorScheme: light === "day" ? "light" : "dark", reducedMotion: moving ? "no-preference" : "reduce" });
  if (hindi) await context.addInitScript(() => localStorage.setItem("taal.language", "hi"));
  const page = await context.newPage(), say = (what) => wrong.push(`${name} ${width}x${height} ${light}: ${what}`);
  page.on("pageerror", (e) => say(`a script failed: ${e.message.slice(0, 200)}`));
  page.on("console", (m) => { if (m.type() === "error" && !(name === "missing" && /404/.test(m.text()))) say(`the console says: ${m.text().slice(0, 200)}`); });
  try {
    await page.goto(url + path);
    await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
    await page.waitForFunction(() => document.querySelector(".field canvas") && document.fonts.status === "loaded" && !document.documentElement.dataset.words);
    await page.waitForTimeout(moving ? 2600 : 700);
    for (const [i, [, code, wait]] of steps.entries()) {
      if (code) { await page.evaluate(`(async () => { ${code}; })()`); await page.waitForTimeout(wait ?? (moving ? 3600 : 450)); }
      if (!chosen(wanted[i])) continue;
      await page.screenshot({ path: `${out}${wanted[i]}.jpg`, type: "jpeg", quality: 88 });
      drawn++;
      for (const problem of await page.evaluate(checks)) wrong.push(`${wanted[i]}: ${problem}`);
    }
  } catch (e) { say(e.message.split("\n")[0]); }
  await context.close();
}
function chosen(name) { return words.every((w) => name.split("-").includes(w) || name.includes(w)); }

// A built site has no ?state= and no /parts, so those are drawn only by a development server.
const built = await fetch(`${url}/parts`).then((r) => r.status === 404), here = WALKS.filter((w) => !built || !/state=|^\/parts/.test(w.path));
if (here.length < WALKS.length) console.log(`A built site: ${WALKS.length - here.length} pages that only development has were left out.`);
const jobs = here.flatMap((w) => SIZES.flatMap((s) => LIGHTS.map((l) => () => walk(w, s, l))));
await Promise.all(Array.from({ length: 6 }, async () => { for (let job; (job = jobs.shift()); ) await job(); }));
await browser.close();
server?.kill();

const seen = [...new Set(wrong)];
console.log(seen.length ? seen.join("\n") : "Nothing wrong.");
console.log(`${drawn} pictures in ${((Date.now() - started) / 1000).toFixed(0)}s, in ${out}`);
process.exit(seen.length || !drawn ? 1 : 0);
