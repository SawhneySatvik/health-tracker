// Takes the still of the lunge for whoever has no live body: the coach at the bottom of a reverse lunge, from the side, with the back leg lit.
// It is the app's own body on the first page, so nothing here is drawn or filmed by anybody else. Run it again when the body, its clothes or the gym change.
//   node src/field/make-lunge.mjs http://127.0.0.1:3000     with the page running and `NEXT_PUBLIC_TAAL_STORY` on
import { realpath, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { openBrowser } from "../../tests/pictures.browser.mjs";

const root = new URL("../../", import.meta.url).pathname, url = process.argv[2] ?? "http://127.0.0.1:3000", STILL_KB = 60, ASK = 1;
const sharp = createRequire(await realpath(join(root, "node_modules/next/package.json")))("sharp"), browser = await openBrowser();
for (const light of ["night", "day"]) {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, colorScheme: light === "day" ? "light" : "dark" })).newPage();
  // a drawing that is thrown away after each frame can't be read, so this page keeps it
  await page.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; window.drawn = []; HTMLCanvasElement.prototype.getContext = function (kind, o) { if (!/webgl/.test(kind)) return get.call(this, kind, o); if (!window.drawn.includes(this)) window.drawn.push(this); return get.call(this, kind, { ...o, preserveDrawingBuffer: true }); }; });
  await page.goto(url); await page.waitForSelector('[data-story="body"]', { timeout: 60000 }); await page.waitForTimeout(3000);
  await page.locator("nav button").nth(ASK).click(); await page.waitForTimeout(Number(process.argv[3] ?? 6000));
  const pictures = await page.evaluate(() => window.drawn.filter((c) => c.width === c.height && c.width > 400).map((c) => c.toDataURL("image/png")));
  if (pictures.length !== 1) throw new Error(`${pictures.length} square pictures, and the body is one`);
  const taken = Buffer.from(pictures[0].split(",")[1], "base64"); let best = null;
  for (let low = 15, high = 80; low <= high; ) { const quality = (low + high) >> 1, picture = await sharp(taken).flatten({ background: "#000" }).resize(960, 960).avif({ quality, effort: 5 }).toBuffer(); if (picture.length <= STILL_KB * 1024) { best = picture; low = quality + 1; } else high = quality - 1; }
  await writeFile(join(root, `public/places/lunge-${light}.avif`), best); console.log(`lunge ${light}: ${(best.length / 1024).toFixed(0)} KB from ${(await sharp(taken).metadata()).width} px`);
}
await browser.close();
