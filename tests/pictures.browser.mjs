// Opens the browser that is already on this computer, so nothing is downloaded.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { chromium } from "playwright";

function browserPath() {
  if (existsSync(chromium.executablePath())) return undefined;
  const cache = `${homedir()}/Library/Caches/ms-playwright`;
  const newest = readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d)).sort().at(-1);
  return `${cache}/${newest}/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
}

/** With the real graphics chip, or the pictures would be drawn far too slowly. `slow` is a computer without one, where every picture is worked out by the processor. `more` is for Chrome itself, such as a pretend camera. */
export const openBrowser = (slow = false, more = []) => chromium.launch({ executablePath: browserPath(), args: [...(slow ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] : ["--use-angle=metal", "--enable-gpu"]), ...more] });

/** Answers the setup once, so the pages of someone who did can be drawn. */
export async function settle(browser, url, { ticks = [], active = "Yes, mostly" } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: "reduce" }), page = await context.newPage();
  await page.goto(`${url}/setup`); await page.waitForTimeout(1500);
  const go = answering(page);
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

/**
 * Taps an answer in setup by its words. With the switch `flows` a question with one answer goes on by itself after a moment, so "Next" is only pressed while the same question is still there,
 * and on a small screen the answer to the health questions comes after the last of them has been seen.
 */
export function answering(page) {
  const main = page.locator("main"), step = () => page.evaluate(() => document.querySelector("[data-flow]")?.getAttribute("data-step") ?? null); let was = null;
  return async (label) => {
    if (label === "Next" && was) {
      const from = was; was = null; // an answer may still be on its way into the device, and "Next" waits for it
      await page.waitForFunction((s) => {
        if (document.querySelector("[data-flow]")?.getAttribute("data-step") !== s) { delete window.pressed; return true; }
        const next = !window.pressed && [...document.querySelectorAll("main button")].find((b) => b.textContent.trim() === "Next" && !b.disabled); if (next) { window.pressed = true; next.click(); }
        return false;
      }, from, { polling: 50, timeout: 20_000 }); return;
    }
    if (label === "None of these" || label === "That’s all of them") for (let n = 0; n < 8 && (await main.getByRole("button", { name: "Read the rest", exact: true }).isVisible()); n++) { await main.getByRole("button", { name: "Read the rest", exact: true }).click(); await page.waitForTimeout(700); }
    // The question is only read once its answer is there: before that the page may still be the one before, or none at all.
    const answer = main.getByRole("button", { name: label, exact: true }).first(); await answer.waitFor();
    // These three lead on by themselves, with or without the switch, so the "Next" after them belongs to the question that follows.
    was = ["Next", "None of these", "That’s all of them", "No medicines"].includes(label) ? null : await step(); await answer.click();
  };
}
/** Starts a workout without the microphone. Before the switch `flows` that was a second button; with it, "Start" asks first, unless that is known. */
export async function startTapping(page, language = "en") {
  const w = JSON.parse(readFileSync(new URL(`../content/words/${language}.json`, import.meta.url), "utf8"));
  const main = page.locator("main"), old = main.getByRole("button", { name: w["try.type"], exact: true }), start = main.getByRole("button", { name: w["move.start"], exact: true });
  await old.or(start).first().waitFor(); if (await old.count()) return old.click();
  // Where the browser has said yes or no already, nothing is asked, so the answer is written down as the page itself would.
  await page.evaluate(() => localStorage.setItem("taal.listen", "no")); await start.click();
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
