// Scrolls the first page slowly and fast, as a hand does, and writes down whether anything pulls it back and how long the frames take.
// node tests/scroll.mjs <url> [folder for the recordings]
import { mkdirSync, writeFileSync } from "node:fs";
import { openBrowser } from "./pictures.browser.mjs";

const [url = "http://127.0.0.1:3310", folder] = process.argv.slice(2);
const SIZES = [{ name: "phone", width: 390, height: 844 }, { name: "laptop", width: 1440, height: 810 }];
/** One wheel or finger step every `every` ms. */
const HANDS = [{ name: "small", steps: 1, by: 240, every: 0 }, { name: "slow", steps: 24, by: 40, every: 60 }, { name: "fast", steps: 12, by: 220, every: 16 }];
const browser = await openBrowser(), out = [];
for (const { name, ...viewport } of SIZES) {
  if (folder) mkdirSync(folder, { recursive: true });
  const context = await browser.newContext({ viewport, colorScheme: "dark", ...(folder && { recordVideo: { dir: folder, size: viewport } }) }), page = await context.newPage();
  await page.goto(url); await page.waitForTimeout(3500); await page.mouse.move(viewport.width / 2, viewport.height / 2);
  for (const hand of HANDS) {
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" })); await page.waitForTimeout(1200);
    await page.evaluate(() => {
      const log = (window.__log = { frames: [], tops: [], last: performance.now(), on: true });
      const tick = (t) => { if (!log.on) return; log.frames.push(t - log.last); log.last = t; log.tops.push([Math.round(t), Math.round(scrollY)]); requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    });
    for (let i = 0; i < hand.steps; i++) { await page.mouse.wheel(0, hand.by); if (hand.every) await page.waitForTimeout(hand.every); }
    await page.waitForTimeout(2500);
    const { frames, tops } = await page.evaluate(() => { window.__log.on = false; return window.__log; });
    const asked = hand.steps * hand.by, most = Math.max(...tops.map((t) => t[1])), end = tops.at(-1)[1], sorted = frames.slice(1).sort((a, b) => a - b), at = (q) => +sorted[Math.floor(sorted.length * q)].toFixed(1);
    out.push({ size: name, hand: hand.name, asked, end, moved_by_itself: end - Math.min(asked, most), pulled_back: Math.max(0, most - end), frames: sorted.length, middle_ms: at(0.5), slow_ms: at(0.95), over_33: sorted.filter((f) => f > 33).length });
  }
  await context.close();
}
await browser.close();
console.table(out);
if (folder) writeFileSync(`${folder}/scroll.json`, JSON.stringify(out, null, 1));
process.exitCode = out.some((o) => o.pulled_back > 2 || Math.abs(o.moved_by_itself) > 2) ? 1 : 0;
