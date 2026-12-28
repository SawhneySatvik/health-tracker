// The weekly card: made on the device, with two numbers and nothing about health, and sent only by a tap.
//   node tests/card.mjs [http://127.0.0.1:3310] [folder for pictures] [--language=en,ta]      NEXT_PUBLIC_TAAL_CARD has to be on there, and NEXT_PUBLIC_TAAL_BUDDY for the cheers.
//   --alone: for a build without the buddy, where no cheers may be spoken of.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { openBrowser, settle, windowFor } from "./pictures.browser.mjs";

const words = process.argv.slice(2), alone = words.includes("--alone"), url = words.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:3310", folder = words.find((a) => !a.startsWith("http") && !a.startsWith("--")), languages = (words.find((a) => a.startsWith("--language="))?.slice(11) ?? "en,ta,ml").split(","), bad = [];
if (folder) mkdirSync(folder, { recursive: true });
const is = (what, ok, more = "") => { console.log(ok ? "ok       " : "NOT RIGHT", what, ok ? "" : String(more).slice(0, 300)); if (!ok) bad.push(what); }, table = JSON.parse(readFileSync("content/words/new/card.json", "utf8"));
const browser = await openBrowser(), kept = await settle(browser, url);

async function open(language, width, height, colorScheme, state) {
  const context = await windowFor(browser, url, { viewport: { width, height }, colorScheme, hasTouch: width < 700, acceptDownloads: true, ...(state && { storageState: state }) }), page = await context.newPage(), asked = [], broke = []; page.setDefaultTimeout(30_000);
  await context.addInitScript((l) => { localStorage.setItem("taal.language", l); window.shared = []; navigator.canShare = () => true; navigator.share = async (x) => { window.shared.push(x.files?.map((f) => `${f.name} ${f.type} ${f.size > 50_000}`).join()); }; addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = "nextjs-portal{display:none}"; document.head.append(s); }); }, language);
  page.on("pageerror", (e) => broke.push(e.message.slice(0, 200))); page.on("request", (r) => { if (r.method() !== "GET") asked.push(`${r.method()} ${new URL(r.url()).pathname}`); });
  return { context, page, asked, broke };
}
const cut = (page) => page.evaluate(() => { const o = []; for (const e of document.querySelectorAll("main h1, main p, main button, main a, main canvas")) { const r = e.getBoundingClientRect(); if (r.width && (r.right > innerWidth + 1 || r.left < -1 || (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== "inline"))) o.push(`${e.tagName}:${(e.textContent ?? "").slice(0, 24)}`); } return o.join(" | "); });

/** Somebody who has just begun: there is nothing to show, and that isn't held against them. */
async function nobody() {
  const { context, page, broke } = await open("en", 390, 844, "dark", kept); await page.goto(`${url}/card`); await page.getByRole("heading", { level: 1 }).filter({ hasText: "No picture yet." }).waitFor();
  const ways = await page.locator("main section a").allInnerTexts(); is("with no movement there is no card, and a kind way to one", (await page.locator("main canvas").count()) === 0 && ways.length === 1, ways.join()); is("nothing broke there", !broke.length, broke.join()); await context.close();
}
/** The made-up person of the example has a week behind her. */
async function week(language, [width, height, light]) {
  const at = `${language} ${width}`, { context, page, asked, broke } = await open(language, width, height, light); await page.goto(`${url}/example`); await page.locator("ul a:not([aria-disabled])").first().waitFor();
  await page.goto(`${url}/progress`); await page.getByRole("link", { name: table["card.open"][language] }).click(); await page.waitForURL("**/card"); const card = page.locator("canvas[data-made]"); await card.waitFor(); asked.length = 0;
  const said = (await card.getAttribute("aria-label")) ?? "", cheers = table["card.cheers"][language].replace("{n}", "2"); is(`${at}: it says how many days, and ${alone ? "nothing of cheers" : "the cheers"}`, /^[1-7] /.test(said) && said.includes(cheers) !== alone && (await page.getByRole("switch").count()) === (alone ? 0 : 1), said); is(`${at}: nothing about health is in it`, !/kg|kcal|mmHg|sugar|sleep|mood|pain/i.test(said), said);
  await page.waitForTimeout(900); is(`${at}: nothing runs off`, !(await cut(page)), await cut(page));
  const picture = () => page.evaluate(() => document.querySelector("main canvas").toDataURL("image/png")), first = await picture();
  if (folder) { writeFileSync(`${folder}/card-${language}-${light}.png`, Buffer.from(first.split(",")[1], "base64")); await page.screenshot({ path: `${folder}/page-${language}-${width}-${light}.png` }); }
  if (!alone) { await page.getByRole("switch").click(); await page.waitForFunction((c) => { const x = document.querySelector("main canvas"); return x?.dataset.made && !x.getAttribute("aria-label").includes(c); }, cheers); await page.waitForTimeout(500); is(`${at}: the cheers can be left out`, (await picture()) !== first); }
  await page.getByRole("button", { name: table["card.other"][language] }).click(); await page.waitForTimeout(1200); await card.waitFor(); is(`${at}: another place`, (await picture()) !== first); is(`${at}: nothing has left so far`, asked.length === 0 && (await page.evaluate(() => window.shared.length)) === 0, asked.join());
  await page.getByRole("button", { name: table["card.share"][language], exact: true }).click(); await page.waitForFunction(() => window.shared.length === 1); is(`${at}: one tap hands the picture to the phone, and to nobody else`, /^taal-\d{4}-\d\d-\d\d\.png image\/png true$/.test(await page.evaluate(() => window.shared[0])) && asked.length === 0, `${await page.evaluate(() => window.shared[0])} ${asked.join()}`);
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: table["card.save"][language] }).click()]); is(`${at}: or it is saved`, /^taal-.*\.png$/.test(file.suggestedFilename()));
  is(`${at}: nothing broke`, !broke.length, broke.join(" | ")); await context.close();
}
const sizes = [[390, 844, "dark"], [1440, 810, "light"], [360, 640, "light"]];
await Promise.all([nobody(), ...languages.map((l, n) => week(l, sizes[n % 3]))].map((p) => p.catch((e) => is("the walk came to its end", false, e.message))));
await browser.close(); console.log(bad.length ? `\n${bad.length} not right` : "\nall right"); process.exit(bad.length ? 1 : 0);
