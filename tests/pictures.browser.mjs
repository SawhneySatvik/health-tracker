// Opens the browser that is already on this computer, so nothing is downloaded.
import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { chromium } from "playwright";

function browserPath() {
  if (existsSync(chromium.executablePath())) return undefined;
  const cache = `${homedir()}/Library/Caches/ms-playwright`;
  const newest = readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d)).sort().at(-1);
  return `${cache}/${newest}/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
}

/** With the real graphics chip, or the pictures would be drawn far too slowly. `slow` is a computer without one, where every picture is worked out by the processor. */
export const openBrowser = (slow = false) => chromium.launch({ executablePath: browserPath(), args: slow ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] : ["--use-angle=metal", "--enable-gpu"] });

/** Answers the setup once, so the pages of someone who did can be drawn. */
export async function settle(browser, url, { ticks = [], active = "Yes, mostly" } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: "reduce" }), page = await context.newPage();
  await page.goto(`${url}/setup`); await page.waitForTimeout(1500);
  const go = (name) => page.getByRole("button", { name, exact: true }).first().click();
  for (const name of ["To get stronger", "Next", "4", "20", "Next", "At home", "Dumbbells", "Next", "Vegetarian", "Next"]) await go(name);
  for (const t of ticks) await page.getByRole("checkbox", { name: t }).click();
  await go(ticks.length ? "That’s all of them" : "None of these"); await page.waitForTimeout(400);
  const some = page.getByRole("button", { name: "Type 2 diabetes", exact: true }); if (ticks.length && (await some.isVisible())) { await some.click(); await go("Next"); }
  for (const name of [active, "Next", "No medicines"]) await go(name);
  await page.getByRole("textbox").nth(1).waitFor(); await page.getByRole("textbox").first().fill("Asha"); await page.getByRole("textbox").nth(1).fill("1994");
  for (const name of ["Next", "Next", "Start with this"]) await go(name);
  await page.waitForURL("**/home"); await page.waitForTimeout(800);
  const state = await context.storageState({ indexedDB: true });
  await context.close();
  return state;
}

/** A new window with what `settle` kept. The copying loses everything about once in a hundred times, with none of our code running, so the copy is looked at first and made again. */
export async function windowFor(browser, url, options) {
  if (!options.storageState) return browser.newContext(options);
  for (let n = 0; ; n++) {
    const context = await browser.newContext(options), page = await context.newPage(), quiet = (r) => r.fulfill({ status: 200, contentType: "text/html", body: "" });
    await context.route("**/*", quiet); await page.goto(url);
    const kept = await page.evaluate(() => new Promise((ok) => { const r = indexedDB.open("taal"); r.onupgradeneeded = () => r.transaction.abort(); r.onerror = () => ok(0); r.onsuccess = () => { const q = r.result.transaction("kept").objectStore("kept").count(); q.onsuccess = () => { r.result.close(); ok(q.result); }; }; }));
    await context.unroute("**/*", quiet); await page.close();
    if (kept > 1 || n > 4) return context;
    await context.close();
  }
}
