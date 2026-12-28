// The page about the reminder call: trying a call on the page, the yes, and the one tap that ends it. The real routes answer, with tests/base.mjs behind them. Nobody is called.
//   node tests/ring.mjs [http://127.0.0.1:3310] [folder for pictures]      NEXT_PUBLIC_TAAL_RING has to be on, with TAAL_TEST_RING_AT set, and tests/base.mjs behind the app
import { randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { openBrowser, settle, windowFor } from "./pictures.browser.mjs";

const [url = "http://127.0.0.1:3310", folder] = process.argv.slice(2), bad = [], W = JSON.parse(readFileSync(new URL("../content/words/new/ring.json", import.meta.url))), LANGUAGES = Object.keys(W["ring.title"]);
if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) { console.error("This makes an account. It only runs against this Mac."); process.exit(1); }
if (folder) mkdirSync(folder, { recursive: true });
const is = (what, ok, more = "") => { console.log(ok ? "ok       " : "NOT RIGHT", what, ok ? "" : String(more).slice(0, 400)); if (!ok) bad.push(what); return ok; };
const browser = await openBrowser(), state = await settle(browser, url);
async function person({ size = [390, 844], light = "dark", language = "en" } = {}) {
  const context = await windowFor(browser, url, { storageState: state, viewport: { width: size[0], height: size[1] }, colorScheme: light, reducedMotion: "reduce", timezoneId: "Asia/Kolkata" }), page = await context.newPage(), sent = [], broke = [];
  await context.addInitScript((l) => { localStorage.setItem("taal.language", l); addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = "nextjs-portal{display:none}"; document.head.append(s); }); }, language);
  page.setDefaultTimeout(20_000); page.on("request", (r) => { if (r.method() === "POST" || r.url().includes("/api/ring")) sent.push(`${r.method()} ${new URL(r.url()).pathname} ${r.postData() ?? ""}`); }); page.on("pageerror", (e) => broke.push(e.message.slice(0, 200)));
  const main = page.locator("main"), say = (k) => W[k][language];
  return { context, page, main, sent, broke, say, tap: (k) => main.getByRole("button", { name: say(k), exact: true }).first().click(), log: () => main.locator("[role=log] li").allInnerTexts(), sees: async (t) => { try { await main.getByText(t).first().waitFor({ timeout: 12_000 }); return true; } catch { return false; } } };
}
/** Anything wider than the page, or cut inside its own box. */
const spill = (page) => page.evaluate(() => [...(document.documentElement.scrollWidth > innerWidth + 1 ? ["the page"] : []), ...[...document.querySelectorAll("main :is(h1,h2,p,li,button,a,span,input)")].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline" && e.clientWidth).map((e) => e.textContent.slice(0, 40))]);

try {
  const p = await person(); await p.page.goto(`${url}/ring`); is("without an account it says what is missing, and asks our server nothing", await p.sees("This works once you are signed in.")); is("so far nothing was asked", p.sent.length === 0, p.sent);
  await p.tap("ring.answer"); const hello = await p.log(); is("the call says first that it is a machine", hello[0] === p.say("ring.c.hello") && hello.at(-1).includes("press 9"), hello);
  await p.tap("ring.say.stop"); is("stop ends it", (await p.log()).at(-1) === p.say("ring.c.stop") && (await p.sees(p.say("ring.over"))), await p.log());
  for (const [a, last] of [["yes", "ring.c.yes"], ["not_today", "ring.c.not_today"], ["hurt", "ring.c.machine"]]) { await p.tap("ring.once_more"); await p.tap("ring.answer"); await p.tap(`ring.say.${a}`); const l = await p.log(); is(`"${p.say(`ring.say.${a}`)}" gets its answer`, l.at(-1) === p.say(last) && (a !== "hurt" || l.at(-2).includes("112")), l); }
  is("trying a call sends nothing anywhere", p.sent.length === 0, p.sent);
  // ---- with an account
  const { page } = p; await page.goto(`${url}/account`); await page.getByLabel("Email address").waitFor(); await page.waitForTimeout(600); if (!(await page.getByRole("button", { name: "I already have an account" }).isVisible())) await page.getByRole("button", { name: /new here|Make an account/i }).first().click();
  await page.getByLabel("Email address").fill(`walk-${randomUUID().slice(0, 8)}@example.com`); await page.getByLabel("Password").fill(randomBytes(9).toString("base64url")); await page.locator("form [type=submit]").click();
  await page.locator("main input[type=checkbox]").waitFor({ state: "attached" }); await page.locator("main label").filter({ has: page.locator("input[type=checkbox]") }).click(); await page.getByRole("button", { name: "Go on" }).click(); await page.waitForTimeout(3000);
  await page.goto(`${url}/ring`); await p.main.getByLabel("At what time").fill("22:30"); await p.tap("ring.yes"); is("no time at night", await p.sees("Nights stay quiet.")); await p.main.getByLabel("At what time").fill("18:30"); await p.tap("ring.yes");
  is("the yes is kept, with its time", await p.sees("Taal calls you every day at 18:30.")); if (folder) await page.screenshot({ path: `${folder}/on.png`, fullPage: true }); await page.reload(); is("also after opening it again", await p.sees("Taal calls you every day at 18:30."));
  is("only the time, the language and the zone went up", p.sent.filter((s) => s.includes('"do":"on"')).every((s) => /^POST \/api\/ring \{"do":"on","at":"\d\d:\d\d","language":"en","zone":"Asia\/(Kolkata|Calcutta)"\}$/.test(s)), p.sent.filter((s) => s.includes("ring")));
  await p.tap("ring.say.stop"); is("one tap ends it", await p.sees("Done. Taal won’t call you.")); await page.reload(); is("and it stays ended", await p.main.getByLabel("At what time").waitFor().then(() => true, () => false));
  if (folder) await page.screenshot({ path: `${folder}/off.png`, fullPage: true }); await page.goto(`${url}/you#ring`); is("it can be found on the page about you", await page.locator('main a[href="/ring"]').waitFor().then(() => true, () => false));
  is("nothing broke", p.broke.length === 0, p.broke); await p.context.close();
} catch (e) { is("the walk came to its end", false, e.message); }

// Every language, at three sizes, before the call and after its longest answer.
const SIZES = [[360, 640, "light"], [390, 844, "dark"], [1280, 720, "dark"]];
await Promise.all([0, 1, 2].map(async (n) => { for (const language of LANGUAGES.filter((_, i) => i % 3 === n)) for (const [w, h, light] of SIZES) {
  const p = await person({ size: [w, h], light, language }); try { await p.page.goto(`${url}/ring`); await p.main.locator("h1").waitFor(); await p.tap("ring.answer"); let cut = await spill(p.page); if (folder) await p.page.screenshot({ path: `${folder}/${language}-${w}-call.png`, fullPage: true });
    await p.tap("ring.say.hurt"); cut = [...cut, ...(await spill(p.page))]; if (folder) await p.page.screenshot({ path: `${folder}/${language}-${w}-hurt.png`, fullPage: true }); if (cut.length || p.broke.length) is(`${language} ${w}`, false, [...cut, ...p.broke]); } catch (e) { is(`${language} ${w}`, false, e.message); } await p.context.close();
} }));
await browser.close(); console.log(bad.length ? `\n${bad.length} not right` : "\nall right"); process.exit(bad.length ? 1 : 0);
