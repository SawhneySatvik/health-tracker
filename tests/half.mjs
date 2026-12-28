// The lesson on small and large screens: the words and the body share the screen, and every button, every warning sign and 112 can be seen.
// node tests/half.mjs <url> [languages] [folder for pictures] [--amma]   --amma: with a person of your own to ring, which has to fit too
import { mkdirSync } from "node:fs";
import { openBrowser } from "./pictures.browser.mjs";

const args = process.argv.slice(2), own = args.includes("--amma"), [url = "http://127.0.0.1:3310", some = "en,ta,ml", folder] = args.filter((a) => a !== "--amma");
const SIZES = [[390, 844], [360, 640], [1440, 810], [1280, 720]], bad = [];
if (folder) mkdirSync(folder, { recursive: true });
/** Everything someone may need, and whether all of it is on the screen with nothing in front of it. */
const look = (page) => page.evaluate(() => {
  const panel = document.querySelector("[role=dialog]"), box = panel.getBoundingClientRect(), hidden = [];
  for (const el of panel.querySelectorAll("a[href], button, input")) {
    const r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, at = document.elementFromPoint(x, y);
    if (r.width < 8 || r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || !(el.contains(at) || at?.contains(el))) hidden.push(el.textContent?.trim() || el.getAttribute("aria-label"));
  }
  const words = panel.querySelector("[class*=words]"), wide = document.documentElement.scrollWidth - innerWidth;
  return { hidden, cut: words.scrollHeight - words.clientHeight, wide, words: innerWidth > innerHeight ? box.width / innerWidth : box.height / innerHeight, buttons: panel.querySelectorAll("a[href], button").length, calls: panel.querySelectorAll('a[href^="tel:"]').length };
});
const browser = await openBrowser();
async function one(language, [width, height]) {
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: "dark", reducedMotion: "reduce" }), page = await context.newPage(), name = `${language}-${width}x${height}`;
  await context.addInitScript((l) => localStorage.setItem("taal.language", l), language);
  if (own) await context.addInitScript(() => localStorage.setItem("taal.amma", JSON.stringify({ name: "Lakshmi Venkataraghavan", number: "+910000000000" })));
  await context.addInitScript(() => addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = "nextjs-portal{display:none}"; document.head.append(s); }));
  const see = async (what, needs) => {
    const s = await look(page), wrong = [...s.hidden.map((h) => `hidden: ${h}`), ...(s.cut > 2 ? [`the words are cut by ${s.cut}px`] : []), ...(s.wide > 0 ? [`${s.wide}px too wide`] : []), ...needs(s)];
    if (folder) await page.screenshot({ path: `${folder}/${name}-${what}.png` });
    console.log(wrong.length ? "NOT RIGHT" : "ok", name, what, `words ${Math.round(s.words * 100)}%`, `${s.buttons} buttons`, wrong.join("; "));
    if (wrong.length) bad.push(`${name} ${what}`);
  };
  await page.goto(`${url}/try`);
  const start = page.locator("main button:not([disabled])").filter({ hasNot: page.locator("svg") });
  // the button that says "none of these" is ready once the body is
  await page.waitForFunction(() => { const b = [...document.querySelectorAll("main section button")][0]; return b && !b.disabled; }, null, { timeout: 40_000 });
  await start.and(page.locator("section button")).first().click();
  await page.waitForFunction(() => { const p = document.querySelector("[role=dialog]"); return p && !p.inert && p.querySelectorAll("button").length > 5; }, null, { timeout: 20_000 }); await page.waitForTimeout(1200);
  await see("lesson", (s) => (width > height ? s.words < 0.45 || s.words > 0.55 : s.words > (height < 700 && language !== "en" ? 0.74 : 0.66)) ? [`the words take ${Math.round(s.words * 100)}%`] : []);
  await page.locator("[role=dialog] [class*=tries] button").last().click(); await page.waitForTimeout(900);
  await see("signs", (s) => (s.buttons < 8 ? ["some signs are missing"] : []));
  await page.locator("[role=dialog] [class*=tries] button").first().click(); await page.waitForTimeout(1500);
  await see("danger", (s) => (s.calls < (own ? 2 : 1) ? ["nobody to call"] : []));
  await context.close();
}
const jobs = some.split(",").flatMap((l) => SIZES.map((s) => [l, s])), next = async () => { for (let j; (j = jobs.shift()); ) await one(...j).catch((e) => { bad.push(j.join()); console.log("FAILED", j.join(" "), e.message.split("\n")[0]); }); };
await Promise.all([next(), next(), next()]);
await browser.close();
console.log(bad.length ? `${bad.length} not right` : "all right"); process.exitCode = bad.length ? 1 : 0;
