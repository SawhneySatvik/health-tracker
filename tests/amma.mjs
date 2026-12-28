// "Someone to call": kept on this device after a yes, below 112 on every danger screen, sent nowhere, and gone when it is taken away.
// node tests/amma.mjs <url>     The switch NEXT_PUBLIC_TAAL_AMMA has to be on there.
import { openBrowser, settle } from "./pictures.browser.mjs";
const url = process.argv[2] ?? "http://127.0.0.1:3310", NAME = "Meenakshi Test", NUMBER = "+910000012345", bad = [], sent = [];
const is = (what, ok, more = "") => { console.log(ok ? "ok       " : "NOT RIGHT", what, ok ? "" : more); if (!ok) bad.push(what); };
const browser = await openBrowser(), days = await settle(browser, url), fresh = async (storageState) => { const p = await (await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce", storageState })).newPage(); p.on("request", (r) => { const all = `${decodeURIComponent(r.url())} ${r.postData() ?? ""}`; if (/Meenakshi|0000012345/.test(all)) sent.push(r.url()); }); return p; };
let page = await fresh(days);
await page.goto(`${url}/you#amma`); await page.waitForSelector("#row-amma form", { timeout: 30_000 });
const [name, number] = [page.locator("#row-amma input").nth(0), page.locator("#row-amma input").nth(1)], keep = page.locator("#row-amma button[type=submit]");
await name.fill(NAME); await number.fill("112"); await keep.click();
is("112 isn't taken as a person", (await page.evaluate(() => localStorage.getItem("taal.amma"))) === null);
await number.fill("+91 00000 12345"); await keep.click();
is("a name and a number are kept here", (await page.evaluate(() => localStorage.getItem("taal.amma"))) === JSON.stringify({ name: NAME, number: NUMBER }));
is("the row says who", (await page.locator("#row-amma > button").innerText()).includes(NAME));
/** The numbers on a danger screen, top to bottom, with how large each stands. */
const calls = () => page.locator('a[href^="tel:"]').evaluateAll((all) => all.map((a) => ({ to: a.getAttribute("href").slice(4), top: a.getBoundingClientRect().top, high: a.getBoundingClientRect().height, text: a.innerText })).sort((a, b) => a.top - b.top));
const danger = async (which) => {
  await page.goto(`${url}/try`);
  await page.waitForFunction(() => { const b = [...document.querySelectorAll("main section button")][0]; return b && !b.disabled; }, null, { timeout: 40_000 });
  await page.locator("main section button").filter({ hasNot: page.locator("svg") }).first().click();
  await page.waitForFunction(() => { const p = document.querySelector("[role=dialog]"); return p && !p.inert && p.querySelectorAll("button").length > 5; }, null, { timeout: 20_000 }); await page.waitForTimeout(900);
  await page.locator("[role=dialog] [class*=tries] button").last().click(); await page.waitForTimeout(700);
  const signs = page.locator("[role=dialog] [class*=tries] button"), words = await signs.allInnerTexts(), at = words.findIndex((w) => which.test(w));
  if (at < 0) return console.log("signs shown:", words.join(" | ")), [];
  await signs.nth(at).click(); await page.waitForTimeout(1200); return calls();
};
const chest = await danger(/chest|tight/i);
is("112 comes first, and yours last", chest[0]?.to === "112" && chest.at(-1)?.to === NUMBER, JSON.stringify(chest));
is("112 is the largest", chest.length > 1 && chest[0].high > chest.at(-1).high, JSON.stringify(chest));
is("your button says the name", Boolean(chest.at(-1)?.text.includes(NAME)));
// A danger sign ends the day for whoever has their days here, so the second one needs a morning of its own: the same days, with the person kept first and then taken away.
const value = await page.evaluate(() => localStorage.getItem("taal.amma")); await page.context().close();
page = await fresh(days); await page.goto(`${url}/you#amma`); await page.evaluate((v) => localStorage.setItem("taal.amma", v), value); await page.reload(); await page.waitForSelector("#row-amma"); is("still there after the page is loaded again", (await page.locator("#row-amma > button").innerText()).includes(NAME));
await page.evaluate(() => localStorage.removeItem("taal.amma"));
const after = await danger(/chest|tight/i);
is("taken away, only 112 is left", after.length === 1 && after[0].to === "112", JSON.stringify(after));
is("no request carried the name or the number", sent.length === 0, sent.join(" "));
await browser.close(); console.log(bad.length ? `${bad.length} not right` : "all right"); process.exitCode = bad.length ? 1 : 0;
