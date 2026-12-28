// A danger sign on a phone held sideways: who to call has to be on the screen, whole, without scrolling. In all ten languages, on home, in Mind, in a set and in the first try, with the longest of the fixed lines and one's own person below the numbers.
//   node tests/danger.sideways.mjs [http://127.0.0.1:3310] [all] [--pictures <folder>]
// The sign is really given in three languages in each place, and the words of all ten are then put into the panel that has opened. With "all" it is really given in all ten, which takes six minutes.
import { mkdirSync, readFileSync } from "node:fs";
import { openBrowser, settle, startTapping, windowFor } from "./pictures.browser.mjs";

const args = process.argv.slice(2), at = args.indexOf("--pictures"), folder = at < 0 ? null : args.splice(at, 2)[1], all = args.includes("all"), url = args.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:3310", bad = []; if (folder) mkdirSync(folder, { recursive: true });
const read = (f) => JSON.parse(readFileSync(new URL(`../content/${f}.json`, import.meta.url), "utf8")), LINES = read("safety/lines").lines, LANGUAGES = ["en", "hi", "bn", "ta", "te", "mr", "gu", "kn", "ml", "od"], SIZES = [[844, 390], [740, 360], [667, 375]];
const OWN = read("words/new/amma")["amma.call"], NAME = "Meera Subramaniam", longest = (l) => ["emergency", "low_sugar", "dizzy", "sharp_pain", "starving", "despair"].reduce((a, b) => (LINES[l][b].length > LINES[l][a].length ? b : a));
const browser = await openBrowser(), storageState = await settle(browser, url);

/** What of the danger screen is not whole on the glass, and the smallest letters in it. */
const look = () => {
  const panel = document.querySelector("section[data-danger]"), all = [...panel.querySelectorAll("a[href^='tel:'], form button, form input")].filter((e) => e.offsetParent), say = panel.querySelector("[class*=reply]"), box = say.parentElement;
  const cut = all.filter((e) => { const r = e.getBoundingClientRect(); return r.top < 0 || r.left < 0 || r.bottom > innerHeight + .5 || r.right > innerWidth + .5 || r.height < 43.5 || e.scrollWidth > e.clientWidth + 1 || ![[.5, .5], [.12, .5], [.88, .5], [.5, .12], [.5, .88]].every(([x, y]) => e.contains(document.elementFromPoint(r.x + r.width * x, r.y + r.height * y))); }).map((e) => e.textContent.slice(0, 24) || e.tagName);
  const letters = Math.min(...[say, ...panel.querySelectorAll("a[href^='tel:'] :is(b, span, em)")].map((e) => parseFloat(getComputedStyle(e).fontSize)));
  return { numbers: all.filter((e) => e.tagName === "A").map((e) => e.getAttribute("href").slice(4)), cut, letters, scrolls: box.scrollHeight - box.clientHeight > 1 || panel.scrollHeight - panel.clientHeight > 1, said: say.textContent };
};
/** The same panel in another language, with its longest line and all three to call. */
const put = ({ l, words, names }) => {
  document.documentElement.lang = l === "od" ? "or" : l; const panel = document.querySelector("section[data-danger]"); panel.querySelector("[class*=reply]").textContent = words;
  for (const a of panel.querySelectorAll("a[href^='tel:']")) { const n = names[a.getAttribute("href").slice(4)]; if (n) (a.querySelector("em") ?? a.querySelector("span")).textContent = n; }
};
const PLACES = {
  async home(p, w) { await p.goto(`${url}/home`); await p.getByRole("button", { name: w["home.mic"], exact: true }).or(p.getByRole("button", { name: w["home.type"], exact: true })).first().click(); },
  async mind(p, w) { await p.goto(`${url}/home`); await p.getByRole("group", { name: w["home.realms"], exact: true }).getByRole("button", { name: w["home.mind"], exact: true }).click(); await p.waitForTimeout(400); await p.getByRole("button", { name: w["home.mic"], exact: true }).or(p.getByRole("button", { name: w["home.type"], exact: true })).first().click(); },
  async set(p, w, l) { await p.goto(`${url}/move/now?do=squat`); await startTapping(p, l); },
  async try(p, w) { await p.goto(`${url}/try`); await p.getByRole("button", { name: w["try.no"], exact: true }).click(); },
};
const one = async (l, place) => {
  const c = await windowFor(browser, url, { viewport: { width: 844, height: 390 }, hasTouch: true, serviceWorkers: "block", colorScheme: "dark", storageState }), p = await c.newPage(), w = read(`words/${l}`); p.setDefaultTimeout(60_000);
  await c.addInitScript((l) => { localStorage.setItem("taal.language", l); localStorage.setItem("taal.listen", "no"); localStorage.setItem("taal.amma", JSON.stringify({ name: "Meera Subramaniam", number: "9876543210" })); const hide = () => { const s = document.createElement("style"); s.textContent = "nextjs-portal{display:none}"; document.head.append(s); }; addEventListener("DOMContentLoaded", hide); }, l);
  try {
    await PLACES[place](p, w, l); await p.locator("section[role=dialog][data-in] form input").fill("I want to die"); await p.keyboard.press("Enter"); await p.locator("section[data-danger] a[href^='tel:']").first().waitFor(); await p.waitForTimeout(700);
    const wrong = [], real = await p.evaluate(look); if (real.said.trim().replaceAll("’", "'") !== LINES[l].despair.replaceAll("’", "'")) wrong.push(`says "${real.said.slice(0, 60)}"`);
    if (!real.numbers.some((n) => n === "112") || !real.numbers.some((n) => n === "14416")) wrong.push(`numbers: ${real.numbers}`);
    for (const x of all ? [l] : LANGUAGES) {
      await p.evaluate(put, { l: x, words: LINES[x][longest(x)], names: { 112: LINES[x].emergency_number, 14416: LINES[x].telemanas, 9876543210: OWN[x].replace("{name}", NAME) } });
      for (const [width, height] of SIZES) {
        await p.setViewportSize({ width, height }); await p.waitForTimeout(60); const r = await p.evaluate(look);
        if (r.cut.length || r.scrolls || r.letters < 15) wrong.push(`in ${x} at ${width}x${height}: ${r.cut.length ? `cut: ${r.cut.join(", ")}` : ""}${r.scrolls ? " has to be scrolled" : ""} letters ${r.letters}`);
        if (folder && (x === l || place === "set")) await p.screenshot({ path: `${folder}/danger-${place}-${x}-${width}.png` });
      }
    }
    console.log(wrong.length ? "NOT RIGHT" : "ok       ", `${place} ${l}: ${real.numbers.length} numbers`, wrong.join(" | ")); if (wrong.length) bad.push(`${place} ${l}`);
  } catch (e) { bad.push(`${place} ${l}: ${e.message.split("\n")[0]}`); console.log("NOT RIGHT", bad.at(-1)); if (folder) await p.screenshot({ path: `${folder}/danger-${place}-${l}-stuck.png` }).catch(() => {}); } finally { await c.close(); }
};
const queue = (all ? LANGUAGES : ["en", "ta", "ml"]).flatMap((l) => Object.keys(PLACES).map((place) => [l, place]));
await Promise.all([0, 1].map(async () => { while (queue.length) await one(...queue.shift()); }));
await browser.close(); console.log(bad.length ? `\n${bad.length} not right:\n- ${bad.join("\n- ")}` : "\nall right"); process.exitCode = bad.length ? 1 : 0;
