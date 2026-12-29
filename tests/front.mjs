// The first page and the example: two taps to a talking body, and one tap to a made-up person's days that touch nothing real.
// node tests/front.mjs <url> [folder for pictures]     NEXT_PUBLIC_TAAL_FRONT has to be on there, and NEXT_PUBLIC_TAAL_BUDDY for the buddy.
import { mkdirSync } from "node:fs";
import { openBrowser, settle, windowFor } from "./pictures.browser.mjs";
const [url = "http://127.0.0.1:3310", folder] = process.argv.slice(2), bad = [], lines = [];
if (folder) mkdirSync(folder, { recursive: true });
const is = (what, ok, more = "") => { lines.push(what); console.log(ok ? "ok       " : "NOT RIGHT", what, ok ? "" : more); if (!ok) bad.push(what); };
const browser = await openBrowser(), kept = await settle(browser, url);
async function open([width, height, colorScheme], state) {
  const context = await windowFor(browser, url, { viewport: { width, height }, colorScheme, hasTouch: width < 700, permissions: ["microphone"], ...(state && { storageState: state }) }), page = await context.newPage(); page.setDefaultTimeout(25_000);
  await context.addInitScript(() => { localStorage.setItem("taal.language", "en"); addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = "nextjs-portal{display:none}"; document.head.append(s); }); });
  const asked = []; page.on("request", (r) => { const p = new URL(r.url()).pathname; if (p.startsWith("/api/") && !/^\/api\/(cards|food|lesson|line)\b/.test(p)) asked.push(`${r.method()} ${p}`); });
  const shot = async (name) => { if (folder) { await page.waitForTimeout(1800); await page.screenshot({ path: `${folder}/${name}-${width}.png` }); } };
  return { context, page, asked, shot };
}
/** Everything a store on this device holds, as one string. */
const held = (page, name) => page.evaluate(async (name) => {
  if (!(await indexedDB.databases()).some((d) => d.name === name)) return null;
  const db = await new Promise((ok) => { const r = indexedDB.open(name); r.onsuccess = () => ok(r.result); }), out = {};
  for (const t of [...db.objectStoreNames].sort()) out[t] = await new Promise((ok) => { const q = db.transaction(t).objectStore(t).getAll(); q.onsuccess = () => ok(q.result); });
  db.close(); return JSON.stringify(out);
}, name);

async function twoTaps(size) {
  const at = `${size[0]}`, { context, page, shot } = await open(size); await page.goto(url); await page.waitForTimeout(1500);
  await page.locator("article").first().getByRole("link", { name: "Try one minute" }).click(); await page.waitForURL("**/try");
  await page.getByRole("button", { name: "None of these" }).click(); const t = Date.now();
  const talks = await page.getByText("Speaking", { exact: true }).waitFor().then(() => true, () => false);
  is(`${at}: two taps, and the body talks`, talks && (await page.locator("[role=dialog] p").nth(2).innerText()).length > 10, (await page.locator("main").innerText()).slice(0, 200)); console.log(`          after ${Date.now() - t} ms`); await shot("talking"); await context.close();
}
async function example(size) {
  const at = `${size[0]}`, { context, page, asked, shot } = await open(size, kept);
  // What is really theirs, before.
  await page.goto(`${url}/you`); await page.locator("#row-goal").waitFor(); const mine = await held(page, "taal"); is(`${at}: there is a real person here to begin with`, Boolean(mine) && mine.length > 200);
  // Who they would really ring, to see that it isn't offered for somebody made up. The number belongs to nobody.
  await page.evaluate(() => localStorage.setItem("taal.amma", JSON.stringify({ name: "Test Contact", number: "+919000000000" })));
  await page.goto(url); await page.waitForTimeout(1200); asked.length = 0;
  // with the walk switched on, its button stands there, and the example opens from its end
  const walk = page.locator("article").first().getByRole("link", { name: "Try the demo" }); if (await walk.count()) { await walk.click(); await page.waitForURL("**/demo"); await page.goto(`${url}/demo#8`); await page.getByRole("link", { name: "Look around on your own" }).click(); } else await page.locator("article").first().getByRole("link", { name: "See an example" }).click(); await page.waitForURL("**/example");
  await page.locator("ul a:not([aria-disabled])").first().waitFor(); is(`${at}: one tap opens it, with no question`, (await page.getByRole("heading", { level: 1 }).innerText()) === "Look around as Asha."); await shot("example");
  const marked = async (where) => is(`${at}: ${where} says that it is an example`, (await page.locator("header").first().innerText()).includes("Example"));
  const to = async (name) => { await page.goto(`${url}/example`); await page.locator("ul a:not([aria-disabled])").first().waitFor(); await page.locator("ul a").filter({ hasText: name }).first().click(); };
  await to("Today"); await page.waitForURL("**/home"); await page.getByText("Slept 5 h").first().waitFor(); await marked("her day"); await shot("day");
  await to("Her week"); await page.waitForURL("**/week"); await page.locator("ol li").first().waitFor(); await marked("her week"); await shot("week");
  const buddy = (await page.goto(`${url}/example`), await page.locator("ul a:not([aria-disabled])").first().waitFor(), await page.locator("ul a").count()) === 4;
  if (buddy) {
    await to("Her buddy"); await page.waitForURL("**/buddy"); await page.getByText("Kabir").first().waitFor(); await marked("her buddy"); await shot("buddy");
    const send = page.getByRole("button", { name: "Well done! That made me happy." }).first(); if (await send.count()) { await send.click(); await page.getByText("2 left today").waitFor(); is(`${at}: a nudge can be sent, to nobody`, true); }
  } else console.log("          the buddy is switched off here");
  await to("A lesson"); await page.waitForURL("**/move/now"); await page.getByText("In the example the coach only shows and talks.").waitFor(); await marked("the lesson"); await shot("lesson");
  await page.getByRole("button", { name: "Start", exact: true }).click(); await page.getByText("Speaking", { exact: true }).waitFor(); await page.waitForTimeout(6000); await shot("lesson-on");
  is(`${at}: the coach shows, and starts no set`, !/Your turn|Squat \d of/i.test(await page.locator("main").innerText()) && !JSON.parse(await held(page, "taal-example")).lines.some((l) => l.source === "coach"));
  await page.getByRole("button", { name: "Something’s wrong" }).first().click(); await page.getByRole("button", { name: /chest/i }).first().click(); await page.locator('a[href="tel:112"]').first().waitFor(); await shot("lesson-danger");
  is(`${at}: a danger sign there offers 112 and not the real person's own contact`, (await page.locator('a[href*="9000000000"]').count()) === 0);
  is(`${at}: and it silences nothing of the real person's`, (await page.evaluate(() => localStorage.getItem("taal.hold"))) === null);
  await page.goto(`${url}/you`); await page.locator("#row-goal").waitFor(); is(`${at}: no account, no deleting and no telephone number in the example`, (await page.locator("#row-account, #row-data, #row-amma").count()) === 0);
  is(`${at}: nothing was sent to our server about a buddy, notifications, an account, the plan or a lent voice`, !asked.some((a) => /buddy|push|account|together|plan|lend|ring|sleep/.test(a)), asked.join(", "));
  is(`${at}: what is really theirs is untouched`, (await held(page, "taal")) === mine);
  await page.goto(`${url}/example`); await page.getByRole("button", { name: "Leave the example" }).click(); await page.waitForURL(url + "/"); await page.waitForTimeout(800);
  is(`${at}: after leaving nothing of it is left`, (await held(page, "taal-example")) === null && !(await page.evaluate(() => sessionStorage.getItem("taal.example"))));
  await page.goto(`${url}/you`); await page.locator("#row-goal").waitFor(); is(`${at}: and they are themself again`, !(await page.locator("header").first().innerText()).includes("Example") && (await held(page, "taal")) === mine); await context.close();
}
/** The last scene holds the most: the languages, a line that was heard, two buttons and the links. In the two languages with the longest words nothing may lie on anything else. */
async function lastScene(sizes) {
  for (const [width, height] of sizes) for (const language of ["ta", "ml"]) {
    const { context, page } = await open([width, height, "light"]); await context.addInitScript((l) => localStorage.setItem("taal.language", l), language);
    await page.goto(url); await page.locator("h1").first().waitFor(); await page.waitForTimeout(900); await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" })); await page.waitForTimeout(1500);
    const wrong = await page.evaluate(() => {
      const scene = [...document.querySelectorAll("article")].at(-1), top = (e) => e.getBoundingClientRect().top, seen = (e) => e.getBoundingClientRect().height, end = (e) => { const r = document.createRange(); r.selectNodeContents(e); return Math.max(e.getBoundingClientRect().bottom, r.getBoundingClientRect().bottom); };
      const parts = [...scene.children].filter(seen).flatMap((e) => (e.querySelector("button[aria-pressed]") ? [...e.children].filter(seen) : [e])), out = parts.slice(1).flatMap((e, i) => (end(parts[i]) > top(e) + 1 ? [`${parts[i].textContent.slice(0, 24)} on ${e.textContent.slice(0, 24)}`] : []));
      if (top(parts[0]) < document.querySelector("header").getBoundingClientRect().bottom - 14) out.push("the title lies under the header"); if (end(parts.at(-1)) > innerHeight && !/auto|scroll/.test(getComputedStyle(scene).overflowY)) out.push("it ends below the screen"); return out;
    });
    is(`${width}x${height} ${language}: the last scene has room for everything`, !wrong.length, wrong.join("; ")); await context.close();
  }
}
const phone = [390, 844, "dark"], laptop = [1440, 810, "light"];
const say = (name) => (e) => is(`${name}: ran to its end`, false, String(e).split("\n").slice(0, 4).join(" "));
await Promise.all([twoTaps(phone).then(() => twoTaps(laptop)).catch(say("two taps")), example(phone).then(() => example(laptop)).catch(say("example"))]);
if (await browser.newPage().then(async (p) => { await p.goto(url); const story = await p.locator("[data-story]").count(); await p.close(); return !story; })) await lastScene([[1280, 720], [1366, 768], [360, 640], [320, 568]]).catch(say("the last scene"));
await browser.close(); console.log(bad.length ? `${bad.length} not right: ${bad.join("; ")}` : `all right, ${lines.length} checks`); process.exit(bad.length ? 1 : 0);
