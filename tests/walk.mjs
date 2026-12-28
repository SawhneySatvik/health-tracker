// Walks from page to page by tapping, the way a person does, and looks at the screen each time: is the body still there after the last page has gone?
// Needs a running app. Costs nothing: the coach is never talked to.
//   node tests/walk.mjs [http://127.0.0.1:3310] [--no-3d]     with --no-3d, on a device that can't draw 3D
import { inflateSync } from "node:zlib";
import { person } from "./days.browser.mjs";
import { answering, openBrowser } from "./pictures.browser.mjs";

const args = process.argv.slice(2), no3d = args.includes("--no-3d"), url = args.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:3310", browser = await openBrowser(), out = new URL("./pictures/walk", import.meta.url).pathname; let missed = 0;

/** Two shares of a part of the screen, from 0 to 1: `all` is not page colour, `warm` is the colour of skin and of her top. The lake with nobody in it has none of that. The gym is warm all over, so there `warm` says nothing. */
async function drawn(page, clip) {
  const png = await page.screenshot({ type: "png", clip }), wide = png.readUInt32BE(16), tall = png.readUInt32BE(20), n = png[25] === 6 ? 4 : 3, parts = [];
  for (let at = 8; at < png.length;) { const long = png.readUInt32BE(at); if (png.toString("latin1", at + 4, at + 8) === "IDAT") parts.push(png.subarray(at + 8, at + 8 + long)); at += long + 12; }
  const raw = inflateSync(Buffer.concat(parts)), row = wide * n; let before = Buffer.alloc(row), off = 0, lit = 0, warm = 0;
  for (let y = 0; y < tall; y++) {
    const how = raw[off++], line = Buffer.from(raw.subarray(off, off + row)); off += row;
    for (let i = 0; i < row; i++) {
      const a = i >= n ? line[i - n] : 0, b = before[i], c = i >= n ? before[i - n] : 0, p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      line[i] = (line[i] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][how]) & 255;
    }
    for (let x = 0; x < wide; x++) if (Math.abs(line[x * n] - 9) + Math.abs(line[x * n + 1] - 11) + Math.abs(line[x * n + 2] - 14) > 24) { lit++; if (line[x * n] - line[x * n + 2] > 30 && line[x * n] - line[x * n + 1] > 12) warm++; }
    before = line;
  }
  return { all: lit / wide / tall, warm: warm / wide / tall };
}

for (const phone of [false, true]) {
  console.log(phone ? "\nphone" : "laptop");
  const m = await person(browser, { url, name: `${no3d ? "no3d-" : ""}${phone ? "phone" : "laptop"}`, phone, no3d, out }), clip = phone ? { x: 20, y: 90, width: 350, height: 170 } : { x: 760, y: 120, width: 440, height: 520 };
  const main = m.page.locator("main"), exact = answering(m.page);
  const here = async (where) => { await m.wait(4500); const share = await drawn(m.page, clip); m.check(`${where}: the body is on the screen (${(share.all * 100).toFixed(0)}% drawn, ${(share.warm * 100).toFixed(1)}% warm)`, share.all > 0.25 && share.warm > 0.008); await m.shot(where.replace(/\W+/g, "-")); };
  try {
    await m.open("/"); await m.wait(2500); await m.tap("Try one minute"); await here("first page to one minute");
    await m.tap("None of these"); await m.until(async () => (await m.panel()).length > 20); await here("the coach comes");
    await m.tap("Done", m.page.locator("[role=dialog]")); await m.wait(1500); await m.tap("Look around"); await here("one minute to home");
    await m.page.getByRole("link", { name: /^(Make it yours|Plan my own week)$/ }).first().click(); await here("home to setup");
    await exact("To get stronger"); await exact("Next"); await exact("3"); await exact("20"); await exact("Next"); await exact("At home"); await exact("Next"); await exact("Vegetarian"); await exact("Next"); await exact("None of these"); await m.wait(400); await exact("Not really"); await exact("Next"); await exact("No medicines"); await m.wait(300);
    await m.page.getByRole("textbox").nth(0).fill("Asha"); await m.page.getByRole("textbox").nth(1).fill("1994"); await exact("Next"); await m.wait(500); await exact("A woman"); await exact("Next"); await m.page.getByRole("button", { name: "Start with this" }).waitFor(); await here("the first week");
    await m.tap("Start with this"); await m.page.waitForURL("**/home"); await here("setup to home");
    await m.tap("Start", main); await here("home to the workout"); await m.page.goBack(); await here("back to home"); await m.tap("Progress"); await here("home to progress"); await m.page.goBack(); await m.wait(800); await m.tap("You"); await here("home to you");
  } catch (e) { m.check("got to the end", false, e.message); await m.shot("stopped").catch(() => {}); }
  m.check("no script failed", !m.broke.length, m.broke.join(" | ")); missed += m.results.filter((r) => !r.held).length; await m.close();
}
await browser.close(); console.log(missed ? `\n${missed} things did not hold.` : "\nEverything held."); process.exit(missed ? 1 : 0);
