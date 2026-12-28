// Three minutes side by side, as two people see them: Meena, who has an account, on a laptop, and Ravi, who has only her link, on a phone. The real routes answer, with tests/base.mjs behind them.
//   node tests/together.mjs [http://127.0.0.1:3310] [folder for pictures]      Its first lines say how to start it. NEXT_PUBLIC_TAAL_BUDDY and NEXT_PUBLIC_TAAL_TOGETHER have to be on.
// The clocks of both windows are moved on by hand, so three minutes take less than one. It makes an account with an address nobody has, on this Mac only.
import { randomBytes, randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { openBrowser, settle, windowFor } from "./pictures.browser.mjs";

const [url = "http://127.0.0.1:3310", folder] = process.argv.slice(2), bad = [];
if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) { console.error("This makes an account. It only runs against this Mac."); process.exit(1); }
if (folder) mkdirSync(folder, { recursive: true });
const is = (what, ok, more = "") => { console.log(ok ? "ok       " : "NOT RIGHT", what, ok ? "" : String(more).slice(0, 400)); if (!ok) bad.push(what); return ok; };
const browser = await openBrowser();

async function person(name, options) {
  const context = await windowFor(browser, url, { colorScheme: "dark", timezoneId: "Asia/Kolkata", ...options }), page = await context.newPage(), asked = [], broke = []; page.setDefaultTimeout(25_000);
  await context.addInitScript(() => {
    localStorage.setItem("taal.language", "en"); window.ears = 0; if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { window.ears++; throw new Error("no"); };
    addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = "nextjs-portal{display:none}"; document.head.append(s); });
  });
  page.on("request", (r) => { if (r.url().includes("/api/together")) asked.push(r.postData() ?? ""); }); page.on("pageerror", (e) => broke.push(e.message.slice(0, 200)));
  const main = page.locator("main");
  return { context, page, asked, broke, main, sees: async (words, ms = 15_000) => { try { await main.getByText(words).first().waitFor({ timeout: ms }); return true; } catch { return false; } }, tap: (words) => main.getByRole("button", { name: words }).first().click(), head: () => main.locator("h1").innerText(), words: () => main.innerText(), shot: async (what) => { if (folder) await page.screenshot({ path: `${folder}/${what}-${name}.png` }); } };
}
const on = async (all, ms) => { for (const p of all) await p.page.clock.fastForward(ms); for (const p of all) await p.page.waitForTimeout(600); };

const meena = await person("meena", { viewport: { width: 1280, height: 800 }, storageState: await settle(browser, url) }), ravi = await person("ravi", { viewport: { width: 390, height: 844 }, hasTouch: true });
try {
  // ---- the two of them know each other
  const { page } = meena; await page.goto(`${url}/account`); await page.getByLabel("Email address").waitFor(); await page.waitForTimeout(600);
  const make = page.getByRole("button", { name: "I already have an account" }); if (!(await make.isVisible())) await page.getByRole("button", { name: /new here|Make an account/i }).first().click();
  await page.getByLabel("Email address").fill(`walk-${randomUUID().slice(0, 8)}@example.com`); await page.getByLabel("Password").fill(randomBytes(9).toString("base64url")); await page.locator("form [type=submit]").click();
  await page.locator("main input[type=checkbox]").waitFor({ state: "attached" }); await page.locator("main label").filter({ has: page.locator("input[type=checkbox]") }).click(); await meena.tap("Go on"); await page.waitForTimeout(1500);
  const keep = page.getByRole("button", { name: /mine|Keep/i }).first(); if (await keep.isVisible().catch(() => false)) await keep.click().catch(() => {}); await page.waitForTimeout(1500);
  await page.goto(`${url}/buddy`); await page.getByLabel("Your first name").fill("Meena"); await page.getByLabel(/^Their (first )?name/).fill("Ravi"); await meena.tap("Make the link"); await meena.sees("Waiting for Ravi");
  const chat = decodeURIComponent((await page.getByRole("link", { name: "WhatsApp" }).getAttribute("href")) ?? ""), link = /http\S+\/with#\S+/.exec(chat)?.[0]; if (!is("there is a link", Boolean(link), chat)) throw new Error("no link");
  await ravi.page.goto(link); await ravi.tap("Yes, I’m in"); await ravi.sees("Nudge Meena");

  // ---- both come to the page
  for (const p of [meena, ravi]) await p.page.clock.install();
  await page.goto(`${url}/buddy`); await page.getByRole("link", { name: "Move together" }).click(); is("she finds it on the buddy page", await meena.sees("Three minutes, side by side.")); is("he isn't there yet", await meena.sees("not here yet") && /Call Ravi over/.test(await meena.words()), await meena.words());
  await ravi.main.getByRole("link", { name: "Move together" }).click(); is("he finds it behind his link", await ravi.sees("Three minutes, side by side.")); await meena.page.getByText("Ravi", { exact: true }).waitFor();
  await page.waitForFunction(() => !document.querySelector("main")?.innerText.includes("not here yet"), null, { timeout: 9000 }).catch(() => {}); is("she sees that he has come", !(await meena.words()).includes("not here yet"), await meena.words());
  await page.waitForTimeout(1500); await meena.shot("meet"); await ravi.shot("meet");
  await ravi.main.getByRole("button", { name: "I’m ready" }).and(ravi.page.locator(":enabled")).waitFor(); await ravi.tap("I’m ready");
  is("he has answered no health questions, so the warning signs come first", (await ravi.sees("Is any of this true for you lately?")) && /Chest pain/.test(await ravi.words())); await ravi.page.waitForTimeout(500); await ravi.shot("question");
  await ravi.tap("None of these"); is("he is ready", await ravi.sees("ready")); await page.waitForTimeout(3500); is("she sees it", /Ravi\s+ready/.test(await meena.words()), await meena.words()); await ravi.shot("waiting");
  await meena.main.getByRole("button", { name: "I’m ready" }).and(page.locator(":enabled")).waitFor(); await meena.tap("I’m ready"); is("she has answered them in setup, and isn't asked again", !(await meena.words()).includes("Is any of this true"));

  // ---- the same start
  const began = (p) => p.page.waitForFunction(() => document.querySelector("main")?.dataset.screen === "go" && Date.now(), null, { timeout: 15_000, polling: 50 }).then(() => Date.now());
  await meena.sees("Together, in"); await Promise.all([meena.shot("soon"), ravi.sees("Together, in").then(() => ravi.shot("soon"))]);
  const [a, b] = await Promise.all([began(meena), began(ravi)]); is(`both begin at the same moment, ${Math.abs(a - b)} ms apart`, Math.abs(a - b) < 600);
  is("with the same movement", (await meena.head()) === (await ravi.head()) && (await meena.head()).length > 3, `${await meena.head()} / ${await ravi.head()}`); is("each sees that the other moves too", (await meena.sees("Ravi is moving with you")) && (await ravi.sees("Meena is moving with you")));
  await on([meena, ravi], 20_000); await page.waitForTimeout(9500); await meena.shot("one"); await ravi.shot("one"); const count = (p) => p.page.locator("[class*=count] span").first().innerText().catch(() => ""); is("it is counted out", /of 5/.test(await count(meena)) && /of 5/.test(await count(ravi)), `${await count(meena)} / ${await count(ravi)}`);
  await on([meena, ravi], 45_000); await page.waitForTimeout(1500); is("the second movement comes for both, also after a phone has slept", (await meena.head()) === (await ravi.head()) && /cat/i.test(await meena.head()), `${await meena.head()} / ${await ravi.head()}`); await meena.shot("two"); await ravi.shot("two");

  // ---- something is wrong with him, and she goes on
  await ravi.tap("Something’s wrong"); is("he can say what is wrong without a word", (await ravi.sees(/dizzy/i)) && (await ravi.main.locator("li button").count()) === 7); await ravi.shot("signs"); await ravi.main.locator("li button").nth(1).click(); is("help comes at once, with the number", (await ravi.page.locator('a[href="tel:112"]').count()) === 1, await ravi.words()); await ravi.page.waitForTimeout(400); await ravi.shot("help");
  await on([meena], 15_000); is("she hears only that he had to go", await meena.sees("Ravi had to go. Carry on")); is("and goes on", (await page.locator("main").getAttribute("data-screen")) === "go"); await meena.shot("left");
  const said = [...meena.asked, ...ravi.asked].map((x) => { const all = JSON.parse(x || "{}"); delete all.token; return JSON.stringify(all); }); is("nothing but ready, here and goodbye ever went out", said.every((x) => /^\{"do":"(here|ready|wait|leave)"\}$/.test(x)), [...new Set(said)].join()); is("no microphone and no camera was asked for", (await page.evaluate(() => window.ears)) + (await ravi.page.evaluate(() => window.ears)) === 0);
  await on([meena], 40_000); await page.waitForTimeout(800); is("then the breath", (await page.locator("main").getAttribute("data-screen")) === "go" && /breath/i.test(await meena.head()), await meena.head()); await page.waitForTimeout(2500); await meena.shot("three"); await on([meena], 90_000); is("she is through", await meena.sees("Side by side, done.")); is("a word to him waits there", await meena.sees("Nudge Ravi")); await meena.shot("done");
  const kept = await page.evaluate(async () => { const db = await new Promise((ok) => { const r = indexedDB.open("taal"); r.onsuccess = () => ok(r.result); }), out = []; for (const t of db.objectStoreNames) out.push(...(await new Promise((ok) => { const q = db.transaction(t).objectStore(t).getAll(); q.onsuccess = () => ok(q.result); }))); db.close(); return out.filter((e) => e?.source === "coach").map((e) => `${e.kind} ${e.data.move ?? e.data.which} ${e.data.reps ?? e.data.minutes}`); }); is("what she did stands in her own days", kept.some((x) => /^set (sit_to_stand|cat_cow) [1-5]$/.test(x)) && kept.every((x) => /^(set|breath) /.test(x)), kept.join(", ")); console.log("          ", kept.join(", "));
  is("nothing broke", !meena.broke.length && !ravi.broke.length, [...meena.broke, ...ravi.broke].join(" | "));
} catch (e) { is("the walk came to its end", false, `${e.message}\n${(await meena.words().catch(() => "")).slice(0, 300)}\n--\n${(await ravi.words().catch(() => "")).slice(0, 300)}`); }
await browser.close(); console.log(bad.length ? `\n${bad.length} not right` : "\nall right"); process.exit(bad.length ? 1 : 0);
