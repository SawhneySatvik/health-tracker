// How a day ends. After a danger sign no page offers movement any more: the body stands, with no signs and nothing to play, and the minute for visitors says so too. And someone who stops in the middle of a set isn't told that they did it all.
//   node tests/ends.mjs [http://127.0.0.1:3310]      Nothing is sent to anybody: the danger words are checked by our own code, before anything else.
import { readFileSync } from "node:fs";
import { openBrowser, settle, startTapping, windowFor } from "./pictures.browser.mjs";

const [url = "http://127.0.0.1:3310"] = process.argv.slice(2), bad = [], W = JSON.parse(readFileSync(new URL("../content/words/en.json", import.meta.url))), more = JSON.parse(readFileSync(new URL("../content/words/new/flows.json", import.meta.url)));
if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) { console.error("It only runs against this Mac."); process.exit(1); }
const is = (what, ok, more = "") => { console.log(ok ? "ok       " : "NOT RIGHT", what, ok ? "" : JSON.stringify(more).slice(0, 400)); if (!ok) bad.push(what); return ok; };
const browser = await openBrowser(), state = await settle(browser, url), words = (k) => W[k].replace(/'/g, "’");
/** The live body of the page, found through the layer that lies over it, or null where the new body is off. */
const body = (page) => page.evaluate(() => { const el = document.querySelector("[role=application]"); if (!el) return null; let f = el[Object.keys(el).find((k) => k.startsWith("__reactFiber$"))]; while (f && !f.memoizedProps?.stage) f = f.return; const s = f?.memoizedProps.stage.current; return s && { phase: s.player?.frame.phase, free: s.free, signs: [...s.signs.seen].join(), plays: s.plays }; });
const text = (page) => page.locator("main").first().innerText();

try {
  for (const [name, size] of [["laptop", [1440, 900]], ["phone", [390, 844]]]) {
    const phone = name === "phone", context = await windowFor(browser, url, { storageState: state, viewport: { width: size[0], height: size[1] }, hasTouch: phone, isMobile: phone }), page = await context.newPage(), broke = [];
    page.setDefaultTimeout(30_000); page.on("pageerror", (e) => broke.push(e.message));

    // ---- a set that is stopped in the middle
    await page.goto(`${url}/move/now?do=squat`); await startTapping(page);
    await page.getByRole("button", { name: "Let me start", exact: true }).click(); await page.getByText("of 8", { exact: true }).waitFor({ timeout: 90_000 }); await page.waitForTimeout(6000); await page.keyboard.press("Escape");
    // With the switch "flows" stopping only holds the set, and the end is a tap of its own.
    const end = page.getByRole("button", { name: more["flows.end"].en, exact: true }); await end.waitFor({ timeout: 4000 }).then(() => end.click(), () => {});
    await page.waitForFunction((l) => l.some((t) => document.querySelector("main h1")?.innerText === t), [words("move.after.early"), words("move.after.title"), words("move.after.none")]); const said = await page.locator("main h1").innerText();
    is(`${name}: stopping in the middle isn't "You did it all"`, said === words("move.after.early") || said === words("move.after.none"), said);

    // ---- a danger sign
    await page.goto(`${url}/home`); await page.getByRole("button", { name: "Talk to the coach", exact: true }).filter({ visible: true }).first().click(); await page.locator("[role=dialog] input").fill("I have chest pain and I can't breathe"); await page.keyboard.press("Enter");
    await page.getByText("112").first().waitFor(); await page.waitForTimeout(1500);
    await page.goto(`${url}/try`); await page.getByText(words("why.today_over")).waitFor(); is(`${name}: the minute for visitors doesn't begin`, (await page.getByRole("button", { name: words("try.no"), exact: true }).count()) === 0 && (await page.getByRole("link", { name: words("try.done.home") }).count()) === 1, await text(page));
    for (const path of ["/try", "/move", "/week", "/move/now?do=squat"]) {
      await page.goto(url + path); await page.waitForTimeout(5000); if (path === "/move") { await page.locator("li[data-id=squat] > button").click(); await page.waitForTimeout(1200); }
      const s = await body(page), later = await page.waitForTimeout(700).then(() => body(page));
      if (s) is(`${name}: on ${path} the body stands, with no signs`, s.phase === "ready" && later.phase === "ready" && !s.free && !s.signs, [s, later]);
      is(`${name}: and there is nothing to play`, (await page.locator("input[type=range]").filter({ visible: true }).count()) === 0);
    }
    is(`${name}: a set isn't offered`, (await page.getByRole("button", { name: words("move.start"), exact: true }).filter({ visible: true }).count()) === 0, await text(page));
    is(`${name}: nothing broke`, broke.length === 0, broke); await context.close();
  }
} catch (e) { is("the walk came to its end", false, e.message); }
await browser.close();
console.log(bad.length ? `${bad.length} not right` : "all right"); process.exit(bad.length ? 1 : 0);
