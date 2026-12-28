// Every screen in the states a person can really find it in, made with real conditions: nobody set up, answers that never come, no signal,
// a server that fails, a browser that keeps nothing, no microphone, and someone held to gentle movement until a doctor agrees.
//
//   node tests/states.mjs [http://127.0.0.1:3320] [words in a name ...]     four sizes, day and night. Several words: a name has to have them all, as in "home night"
//   node tests/states.mjs --read ...                                        one size, and prints what each screen says
import { mkdirSync } from "node:fs";
import { openBrowser, settle, windowFor } from "./pictures.browser.mjs";
import { checks } from "./pictures.checks.mjs";

const args = process.argv.slice(2), read = args.includes("--read"), url = args.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:3320", words = args.filter((a) => !a.startsWith("http") && !a.startsWith("--"));
const out = new URL("./pictures/states/", import.meta.url).pathname; mkdirSync(out, { recursive: true });
const SIZES = read ? [[1280, 720]] : [[360, 640], [390, 844], [1280, 720], [1440, 900]], LIGHTS = read ? ["night"] : ["night", "day"];
const browser = await openBrowser(), well = await settle(browser, url), held = await settle(browser, url, { ticks: [/heart disease, stroke, diabetes/, /chest/i], active: "Not really" }), wrong = [];

const tap = (name) => (p) => p.getByRole("button", { name, exact: true }).filter({ visible: true }).first().click();
const SCREENS = [["first", "/"], ["try", "/try"], ["setup", "/setup"], ["home", "/home"], ["week", "/week"], ["library", "/move"], ["workout", "/move/now"], ["meals", "/meals"], ["plate", "/plate"], ["progress", "/progress"], ["pain", "/pain"], ["calm", "/calm"], ["catchup", "/home?catchup"], ["account", "/account"], ["voice", "/account/voice"], ["evening", "/evening"], ["you", "/you"], ["doctor", "/doctor"], ["credits", "/credits"], ["features", "/features"], ["safety", "/safety"], ["privacy", "/privacy"], ["about", "/about"], ...((await fetch(`${url}/meals/list`)).ok ? [["list", "/meals/list"]] : [])];
const hang = (c) => c.route(/\/api\//, () => {}), fail = (c) => c.route(/\/api\//, (r) => r.fulfill({ status: 500, body: "" }));
/** `only`: the state means nothing on the other screens. `on`: what to press before looking. */
const STATES = {
  empty: { who: null },
  loading: { who: well, before: hang },
  // the minute with the coach is started too, since that is where a missing signal or server would show
  offline: { who: well, on: { try: tap("None of these") }, after: async (p, c) => { await c.setOffline(true); await p.waitForTimeout(500); } },
  error: { who: well, before: fail, on: { try: tap("None of these") } },
  nothing_kept: { who: null, before: (c) => c.addInitScript(() => { IDBFactory.prototype.open = () => { throw new DOMException("no", "SecurityError"); }; }) },
  no_microphone: {
    who: well, before: (c) => c.addInitScript(() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException("no", "NotAllowedError"); }; }),
    on: { home: tap("Type to the coach"), workout: tap("Start"), try: tap("None of these"), setup: tap("Answer by talking") }, only: ["home", "workout", "try", "setup"], nobody: ["setup"],
  },
  gentle: { who: held },
};

async function draw([name, path], [state, s], [width, height], light) {
  const id = `${name}-${state}-${width}x${height}-${light}`, phone = width < 760;
  const c = await windowFor(browser, url, { storageState: s.nobody?.includes(name) ? undefined : s.who ?? undefined, viewport: { width, height }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone, colorScheme: light === "day" ? "light" : "dark", reducedMotion: "reduce", serviceWorkers: "block", permissions: state === "no_microphone" ? [] : ["microphone"] });
  await s.before?.(c); const p = await c.newPage(), bad = (w) => wrong.push(`${id}: ${w}`);
  p.on("pageerror", (e) => bad(`a script failed: ${e.message.slice(0, 160)}`));
  try {
    await p.goto(url + path); await p.waitForTimeout(3000); await s.after?.(p, c);
    const go = s.on?.[name]; if (go) { await go(p); await p.waitForTimeout(6000); }
    const said = (await p.locator("body").innerText()).replace(/\n+/g, " / ");
    if ((await p.locator("main").innerText()).trim().length < 12) bad("is as good as empty");
    if (/undefined|NaN|\[object|Invalid Date/.test(said)) bad(`shows ${/undefined|NaN|\[object|Invalid Date/.exec(said)[0]}`);
    await p.screenshot({ path: `${out}${id}.jpg`, type: "jpeg", quality: 85 });
    for (const w of await p.evaluate(checks)) bad(w);
    if (read) console.log(`\n${name}, ${state}\n   ${said.slice(0, 700)}`);
  } catch (e) { bad(e.message.split("\n")[0]); }
  await c.close();
}
const jobs = SCREENS.flatMap((x) => Object.entries(STATES).filter(([, s]) => !s.only || s.only.includes(x[0])).flatMap((s) => SIZES.flatMap((z) => LIGHTS.map((l) => [x, s, z, l])))).filter(([x, s, z, l]) => words.every((w) => `${x[0]}-${s[0]}-${z.join("x")}-${l}`.includes(w))), all = jobs.length;
if (!all) { console.error(`No picture has all of these in its name: ${words.join(" ")}`); await browser.close(); process.exit(1); }
await Promise.all(Array.from({ length: read ? 1 : 5 }, async () => { for (let j; (j = jobs.shift()); ) await draw(...j); }));
await browser.close();
console.log(wrong.length ? `\n${wrong.join("\n")}` : "\nNothing wrong."); console.log(`${all} pictures in ${out}`); process.exit(wrong.length ? 1 : 0);
