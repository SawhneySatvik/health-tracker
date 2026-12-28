// One real notification: Google Chrome itself, with a profile of its own, gets an address at Google's push service, its page is closed, and a nudge arrives.
//   node tests/push.chrome.mjs [http://127.0.0.1:3310]      The app with tests/base.mjs behind it and keys for notifications. tests/base.mjs says how to start it
// It opens a window of Chrome for about half a minute. Two made-up people, and a database that lives in memory. The lines go through Google's service, encrypted.
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { openBrowser, settle, windowFor } from "./pictures.browser.mjs";

const url = process.argv[2] ?? "http://127.0.0.1:3310", bad = [];
if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) { console.error("This makes an account. It only runs against this Mac."); process.exit(1); }
const is = (what, ok, more = "") => { console.log(ok ? "ok       " : "NOT RIGHT", what, ok ? "" : String(more).slice(0, 500)); if (!ok) bad.push(what); return ok; };
/** A place where it is midday right now. A nudge waits for the morning otherwise. */
const midday = () => { let d = (12 - new Date().getUTCHours() + 24) % 24; if (d > 12) d -= 24; return d ? `Etc/GMT${d > 0 ? "-" : "+"}${Math.abs(d)}` : "Etc/UTC"; };

const browser = await openBrowser(), folder = mkdtempSync(join(tmpdir(), "taal-chrome-"));
const context = await windowFor(browser, url, { viewport: { width: 1280, height: 800 }, storageState: await settle(browser, url) }), page = await context.newPage(); page.setDefaultTimeout(25_000);
const chrome = await chromium.launchPersistentContext(folder, { channel: "chrome", headless: false, viewport: null, timezoneId: midday(), ignoreDefaultArgs: ["--disable-component-extensions-with-background-pages", "--disable-background-networking"], args: ["--window-size=520,900", "--no-first-run"] });
try {
  for (const c of [context, chrome]) await c.addInitScript(() => localStorage.setItem("taal.language", "en"));
  await chrome.grantPermissions(["notifications"], { origin: url });
  // ---- Meena has an account and asks Ravi
  await page.goto(`${url}/account`); await page.getByLabel("Email address").waitFor(); await page.waitForTimeout(600);
  if (!(await page.getByRole("button", { name: "I already have an account" }).isVisible())) await page.getByRole("button", { name: /new here|Make an account/i }).first().click();
  await page.getByLabel("Email address").fill(`walk-${randomUUID().slice(0, 8)}@example.com`); await page.getByLabel("Password").fill(randomBytes(9).toString("base64url")); await page.locator("form [type=submit]").click();
  await page.locator("main input[type=checkbox]").waitFor({ state: "attached" }); await page.locator("main label").filter({ has: page.locator("input[type=checkbox]") }).click(); await page.getByRole("button", { name: "Go on" }).click(); await page.waitForTimeout(3000);
  await page.goto(`${url}/buddy`); await page.getByLabel("Your first name").fill("Meena"); await page.getByLabel(/^Their (first )?name/).fill("Ravi"); await page.getByRole("button", { name: "Make the link" }).click(); await page.getByText("Waiting for Ravi").waitFor();
  const link = /http\S+\/with#\S+/.exec(decodeURIComponent((await page.getByRole("link", { name: "WhatsApp" }).getAttribute("href")) ?? ""))[0];
  // ---- Ravi opens it in Google Chrome, and wants to be told
  const his = await chrome.newPage(); his.setDefaultTimeout(25_000); console.log("          Chrome", chrome.browser()?.version() ?? "", await his.evaluate(() => navigator.userAgentData?.brands?.map((b) => `${b.brand} ${b.version}`).join(", ")).catch(() => ""));
  await his.goto(link); await his.getByRole("button", { name: "Yes, I’m in" }).click(); await his.getByText("Nudge Meena").waitFor(); const ask = his.getByRole("button", { name: "Allow notifications" }); if (await ask.isVisible().catch(() => false)) await ask.click();
  const one = his.getByRole("switch", { name: /^A nudge/ }); await one.waitFor({ state: "attached" }); await his.locator("label", { hasText: "A nudge" }).first().click(); await his.waitForTimeout(9000);
  const at = await his.evaluate(async () => { const s = await (await navigator.serviceWorker.getRegistration("/"))?.pushManager.getSubscription(); return { place: s ? new URL(s.endpoint).hostname : null, may: Notification.permission }; });
  if (!is("Chrome has an address at a real push service", Boolean(at.place) && !/127|localhost/.test(at.place) && (await one.isChecked()), `${JSON.stringify(at)} ${(await his.locator("main").innerText()).slice(-400)}`)) throw new Error("no address"); console.log("          at", at.place);
  // ---- the page is closed, and Meena nudges
  const empty = await chrome.newPage(); await his.close(); is("no page of Taal is open", chrome.pages().every((p) => !p.url().startsWith(url)));
  await page.evaluate(() => dispatchEvent(new Event("focus"))); await page.getByText("Ravi is with you").waitFor(); const t = Date.now(); await page.getByRole("button", { name: "I'm with you." }).click(); await page.getByText("2 left today").waitFor();
  let came = null; const worker = () => chrome.serviceWorkers().find((w) => w.url().startsWith(url));
  for (let n = 0; n < 40 && !came; n++) { await empty.waitForTimeout(500); came = await worker()?.evaluate(async () => (await self.registration.getNotifications()).map((x) => ({ title: x.title, body: x.body, tag: x.tag, lang: x.lang, to: x.data?.url }))[0] ?? null).catch(() => null); }
  if (!came) { await empty.goto(`${url}/manifest.webmanifest`).catch(() => {}); came = await empty.evaluate(async () => { const r = await navigator.serviceWorker?.getRegistration("/"); return (await r?.getNotifications())?.map((x) => ({ title: x.title, body: x.body, tag: x.tag, lang: x.lang, to: x.data?.url }))[0] ?? null; }).catch(() => null); }
  is("the nudge came with the page closed", came?.body.includes("I'm with you."), JSON.stringify(came)); console.log(`          after about ${((Date.now() - t) / 1000).toFixed(1)} s:`, JSON.stringify(came)); is("it leads to his page, and carries no token", came?.to === "/with" && !JSON.stringify(came).includes(link.split("#")[1]), came?.to);
} catch (e) { is("the walk came to its end", false, e.message); }
await chrome.close(); await browser.close(); rmSync(folder, { recursive: true, force: true }); console.log(bad.length ? `\n${bad.length} not right` : "\nall right"); process.exit(bad.length ? 1 : 0);
