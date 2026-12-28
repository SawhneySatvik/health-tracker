// Last night's sleep through the real page, in a real browser, against a stand-in for Google that this file starts. No real account and no real watch is in it.
//   node tests/sleep.mjs [--url=http://127.0.0.1:3310] [--port=3397] [--looks]
// The app there needs NEXT_PUBLIC_TAAL_SLEEP=on, TAAL_GOOGLE_HEALTH_ID=stand-in-id, TAAL_GOOGLE_HEALTH_SECRET=stand-in-secret and TAAL_GOOGLE_HEALTH_AT=http://127.0.0.1:3397.
// `--looks` draws every page in every language and size as well, looks for words that don't fit, and keeps the pictures in tests/pictures/sleep.
import { mkdirSync, readFileSync } from "node:fs";
import { openBrowser, settle, windowFor } from "./pictures.browser.mjs";
import { google, SECRET } from "./sleep.google.mjs";

const flag = (f, or) => process.argv.find((a) => a.startsWith(`--${f}=`))?.split("=").slice(1).join("=") ?? or, url = flag("url", "http://127.0.0.1:3310"), looks = process.argv.includes("--looks"), out = "tests/pictures/sleep";
const W = JSON.parse(readFileSync("content/words/new/sleep.json", "utf8")), bad = [], en = (k, o = {}) => Object.entries(o).reduce((t, [a, b]) => t.replace(`{${a}}`, b), W[k].en);
const plain = (t) => t.replaceAll("\u00a0", " ");
const is = (what, ok, saw = "") => { console.log(ok ? "ok       " : "NOT RIGHT", what, ok ? "" : JSON.stringify(saw)?.slice(0, 500)); if (!ok) bad.push(what); };
const g = await google(Number(flag("port", 3397)), { back: [`${url}/api/sleep/back`] }), browser = await openBrowser(), state = await settle(browser, url);
/** What the person let be written down for a night, as it lies on the device. */
const nights = (page) => page.evaluate(() => new Promise((ok) => { const r = indexedDB.open("taal"); r.onsuccess = () => { const db = r.result, all = [...db.objectStoreNames].map((n) => new Promise((done) => { const q = db.transaction(n).objectStore(n).getAll(); q.onsuccess = () => done(q.result); })); void Promise.all(all).then((rows) => { db.close(); const found = new Map(); const look = (x) => { if (!x || typeof x !== "object") return; if (x.kind === "sleep" && x.data) found.set(x.id, x); else for (const v of Object.values(x)) look(v); }; look(rows); const gone = new Set([...found.values()].flatMap((e) => (e.replaces ? [e.replaces] : []))); ok([...found.values()].filter((e) => !gone.has(e.id) && !e.gone).map((e) => ({ minutes: Math.round(e.data.hours * 60), source: e.source, sure: e.sure }))); }); }; }));

/** What left the page and shouldn't have: the night, in any of its shapes, or anything of Google's. `"slept":null` is what the specialists are told. */
const told = (p, night) => p.sent.filter((s) => night.test(s) || /ya29|"slept":[^n]|"hours":|google_health/.test(s) || s.includes(SECRET)).map((s) => s.slice(0, 300));

/** A new window of someone who has set up, and everything that left it. */
async function person({ size = [390, 844], light = "dark", language = "en", real = false } = {}) {
  g.again(); const context = await windowFor(browser, url, { storageState: state, viewport: { width: size[0], height: size[1] }, reducedMotion: "reduce", colorScheme: light });
  await context.addInitScript(([l, d]) => { localStorage.setItem("taal.language", l); localStorage.setItem("taal.light", d); }, [language, light === "light" ? "day" : "night"]);
  if (new Date().getHours() < 5 && !real) await context.clock.setFixedTime(new Date(new Date().setHours(9, 0, 0, 0))); // at night the page is told that it is morning
  const page = await context.newPage(), sent = [], broke = []; page.on("pageerror", (e) => broke.push(e.message)); page.on("console", (m) => { if (m.type() === "error") broke.push(m.text()); sent.push(m.text()); });
  page.on("request", (r) => { if (!r.url().startsWith(g.url)) sent.push(`${r.url()} ${r.postData() ?? ""}`); });
  const h1 = page.locator("main h1"), press = (name, exact = true) => page.getByRole("button", { name, exact }).or(page.getByRole("link", { name, exact })).filter({ visible: true }).first().click();
  const me = {
    page, sent, broke, context, press, h1: async () => plain(await h1.innerText()), text: async () => plain(await page.locator("main").innerText()), nights: () => nights(page),
    until: async (title) => { const ok = await h1.filter({ hasText: title }).waitFor({ timeout: 15_000 }).then(() => true, () => false); if (!ok) console.log("   the page says:", (await me.text().catch(() => "nothing")).slice(0, 200)); return ok; },
    /** To Google and back, with this answer. */
    async read(says, { yes = true, ticked = true } = {}) {
      g.says = says; g.ticked = ticked; await page.goto(`${url}/sleep`); await page.locator(`a[href="/api/sleep/google"]`).click(); await page.waitForURL(`${g.url}/**`);
      const back = page.waitForRequest((r) => r.url().startsWith(`${url}/api/sleep/back`)); await page.getByRole("button", { name: yes ? "Continue" : "Cancel" }).click(); me.back = (await back).url(); await page.waitForURL((u) => u.pathname === "/sleep" && !u.search);
      await page.waitForFunction((w) => { const h = document.querySelector("main h1"); return h && !document.querySelector("main[aria-busy=true]") && !w.includes(h.textContent); }, Object.values(W["sleep.reading"]), { timeout: 15_000 });
    },
    async end() { is("  nothing broke, and Google was asked for nothing strange", !broke.length && !g.problems.length, [broke, g.problems]); is("  every permission was given back", g.open() === 0, g.calls); await context.close(); },
  };
  return me;
}

{ console.log("\nA usual night, said yes to");
  const p = await person(), line = p.page.locator('#today a[href="/sleep"], main a[href="/sleep"]').first(), evening = new Date().getHours() >= 18; await p.page.goto(`${url}/home`);
  if (evening) { console.log("not now  the line on the home page: from six the evening has its own"); await p.page.goto(`${url}/sleep`); } else { is("the home page has one quiet line for it", await line.waitFor({ timeout: 20_000 }).then(() => true, () => false)); await line.click(); }
  await p.until(W["sleep.title"].en); const t = await p.text();
  is("the notice comes before Google: what, why, who, where, and afterwards", ["read", "for", "who", "where", "after"].every((k) => t.includes(en(`sleep.${k}.text`))), t);
  is("the sentence Google asks for is there, with both links", (await p.page.locator('main a[href^="https://developers.google.com/health/policies/"]').count()) === 2 && t.includes("Limited Use requirements"), t);
  is("nothing was asked at Google yet", g.calls.length === 0, g.calls);
  await p.read("usual"); is("the night is shown", (await p.h1()) === "You slept 7 h 10 min last night.", await p.h1()); is("with where it is from", /From Google Health, \d{1,2}:\d\d to \d{1,2}:\d\d\./.test(await p.text()), await p.text());
  is("nothing is written down before the yes", (await p.nights()).length === 0, await p.nights()); is("the permission is back at Google already", g.open() === 0 && g.calls.at(-1) === "POST /revoke", g.calls);
  is("the title is read out, not the top of the page", await p.page.evaluate(() => document.activeElement?.tagName === "H1"));
  await p.press(en("sleep.yes")); is("it is written down", await p.until("I’ve written it down.")); is("once, with its source", JSON.stringify(await p.nights()) === '[{"minutes":430,"source":"google_health","sure":"confirmed"}]', await p.nights()); await p.page.getByText(en("sleep.same")).waitFor({ timeout: 15_000 }).catch(() => {}); is("a usual night leaves today as it is", (await p.text()).includes(en("sleep.same")), await p.text());
  is("no request, no address and no message of the page held the number, the code's token or the secret", !told(p, /\b430\b|7\.17/).length, told(p, /\b430\b|7\.17/));
  await p.page.goto(`${url}/home`); await p.page.getByText("7 h 10").first().waitFor({ state: "attached", timeout: 15_000 }).then(() => is("the home page has it", true), () => is("the home page has it", false)); is("and the line for it is gone", (await line.count()) === 0);
  await p.page.goto(`${url}/sleep`); await p.until(W["sleep.title"].en); is("the page loaded anew asks nothing again", g.calls.filter((c) => c.startsWith("POST /token")).length === 1, g.calls); await p.end(); }

{ console.log("\nChanged, and taken back");
  const p = await person(); await p.read("usual"); await p.press(en("sleep.change")); await p.until(en("sleep.how")); const hours = p.page.locator("main select").nth(0), minutes = p.page.locator("main select").nth(1);
  is("it starts with Google's number", (await hours.inputValue()) === "7" && (await minutes.inputValue()) === "10"); await hours.selectOption("6"); await minutes.selectOption("30"); await p.press(en("sleep.write")); await p.until("I’ve written it down.");
  is("the person's number is written down", JSON.stringify(await p.nights()) === '[{"minutes":390,"source":"google_health","sure":"said"}]', await p.nights());
  await p.press("Take it back"); is("taken back, nothing is there", (await p.until(en("sleep.none"))) && (await p.nights()).length === 0, await p.nights()); await p.end(); }

{ console.log("\nRefused");
  const p = await person(); await p.read("usual"); await p.press(en("sleep.no")); is("nothing is written down", (await p.until(en("sleep.none"))) && (await p.nights()).length === 0, await p.nights()); await p.end(); }

{ console.log("\nA short night, and the same night said aloud");
  const p = await person(), plan = async () => { await p.page.goto(`${url}/home#today`); await p.page.waitForTimeout(2500); return p.page.locator("#today").innerText().catch(() => p.page.locator("main").innerText()); }, full = await plan();
  await p.read("short"); await p.press(en("sleep.yes")); await p.until("I’ve written it down."); await p.page.getByText(en("sleep.lighter")).or(p.page.getByText(en("sleep.same"))).waitFor({ timeout: 15_000 }).catch(() => {}); const said = await p.text(), google = await plan();
  is("the page says whether today is lighter", said.includes(en("sleep.lighter")) || said.includes(en("sleep.same")), said); console.log("         it says:", said.includes(en("sleep.lighter")) ? "lighter" : "the same (nothing that a short night changes is planned today)");
  const q = await person(); await q.page.goto(`${url}/sleep`); await q.press(en("sleep.myself")); await q.until(en("sleep.how")); is("the hours start empty, and nothing can be sent like that", await q.page.getByRole("button", { name: en("sleep.write") }).isDisabled());
  await q.page.locator("main select").nth(0).selectOption("4"); await q.press(en("sleep.write")); await q.until("I’ve written it down."); is("said by hand it is their own", JSON.stringify(await q.nights()) === '[{"minutes":240,"source":"tap","sure":"said"}]', await q.nights());
  await q.page.goto(`${url}/home#today`); await q.page.waitForTimeout(2500); const own = await q.page.locator("#today").innerText().catch(() => q.page.locator("main").innerText());
  const rest = (t) => t.replace(/\d+:\d\d\nSlept 4 hours\nHealth\n/, "").replace(/Now, \d+:\d\d/, ""); // the night itself stands at its own hour in each
  is("the home page is the same after both, and says why it is lighter", rest(google) === rest(own) && /You slept 4 hours, so today is lighter/.test(own), [google, own]); console.log(`         and ${google === full ? "no different from" : "different from"} a day without a night`); is("and nobody was told of the short night", !told(p, /\b240\b/).length, told(p, /\b240\b/)); await p.end(); await q.end(); }

{ console.log("\nThey said it first");
  const p = await person(); await p.page.goto(`${url}/sleep`); await p.press(en("sleep.myself")); await p.until(en("sleep.how")); await p.page.locator("main select").nth(0).selectOption("5"); await p.press(en("sleep.write")); await p.until("I’ve written it down.");
  await p.read("usual"); is("both are shown", (await p.h1()) === "You said 5 hours. Google Health says 7 h 10 min.", await p.h1()); await p.press(en("sleep.keep", { yours: "5 hours" })); is("theirs stays", (await p.until("Your 5 hours counts")) && JSON.stringify(await p.nights()) === '[{"minutes":300,"source":"tap","sure":"said"}]', await p.nights());
  await p.read("usual"); await p.press(en("sleep.take", { google: "7 h 10 min" })); await p.until("I’ve written it down."); is("Google's only when they choose it", (await p.nights())[0]?.minutes === 430 && (await p.nights()).length === 1, await p.nights());
  await p.press("Take it back"); is("and a change of mind brings theirs back", (await p.until("Your 5 hours counts")) && (await p.nights())[0]?.minutes === 300, await p.nights()); await p.end(); }

{ console.log("\nA forged way back, and a used one");
  const p = await person(); await p.page.goto(`${url}/sleep`); await p.page.locator('a[href="/api/sleep/google"]').click(); await p.page.waitForURL(`${g.url}/**`); await p.page.goto(`${url}/api/sleep/back?code=forged&state=forged`); is("a forged one is refused kindly", await p.until(en("sleep.why.wrong"))); is("and Google was never asked", !g.calls.some((c) => c.includes("token")), g.calls);
  await p.press("Try again"); is("trying again starts at the notice", await p.until(en("sleep.title")));
  await p.read("usual"); await p.press(en("sleep.no")); g.calls.length = 0; await p.page.goto(p.back); is("the same way back a second time gives nothing", await p.until(en("sleep.why.old"))); is("and Google isn't asked again", g.calls.length === 0, g.calls); await p.end(); }

{ console.log("\nEvery way it can come to nothing");
  const p = await person(), no = async (says, why, o) => { await p.read(says, o); const t = await p.text(); is(`${says}${o ? ` ${JSON.stringify(o)}` : ""}: ${en(`sleep.why.${why}`)}`, (await p.h1()) === en(`sleep.why.${why}`), t); is("  with a way on", t.includes(en("sleep.myself")) && t.includes("See today"), t); };
  await no("not_linked", "not_linked"); await no("none", "nothing"); await no("missing", "nothing"); await no("before", "older"); await no("working", "working"); await no("usual", "said_no", { yes: false }); await no("usual", "unticked", { ticked: false });
  if (new Date().getHours() >= 1 && new Date().getHours() < 4) { const q = await person({ real: true }); await q.read("usual"); is("before four in the morning it waits for the day", (await q.h1()) === en("sleep.why.early") && (await q.nights()).length === 0, await q.text()); await q.end(); } else console.log("not now  before four in the morning it waits for the day: that can only be looked at between one and four");
  await no("denied", "kept_back"); await no("quota", "busy"); await no("away", "away"); is("nothing was written down", (await p.nights()).length === 0, await p.nights());
  g.keeps = true; await p.read("usual"); is("a permission that stays is told, with where to end it", (await p.text()).includes(en("sleep.left")) && (await p.page.locator('main a[href="https://myaccount.google.com/connections"]').count()) === 1, await p.text()); g.tokens.clear();
  await p.page.goto(`${url}/sleep`); await p.until(en("sleep.title")); await p.context.setOffline(true); await p.page.getByText(en("sleep.offline")).waitFor({ timeout: 5000 }).catch(() => {}); is("without signal it says so, and their own word still works", (await p.text()).includes(en("sleep.offline")) && (await p.page.locator('a[href="/api/sleep/google"]').count()) === 0, await p.text()); await p.context.setOffline(false);
  p.broke.splice(0, p.broke.length, ...p.broke.filter((b) => !/ERR_INTERNET_DISCONNECTED|WebSocket/.test(b))); await p.end(); }

{ console.log("\nWith the keyboard alone");
  const p = await person({ size: [1440, 810] }), on = () => p.page.evaluate(() => (document.activeElement?.textContent ?? "").trim()), tab = async (to) => { for (let i = 0; i < 40; i++) { if ((await on()) === to) return true; await p.page.keyboard.press("Tab"); } return false; };
  await p.page.goto(`${url}/sleep`); await p.until(en("sleep.title")); is("Google's button can be reached", await tab(en("sleep.go"))); is("and seen", await p.page.evaluate(() => { const s = getComputedStyle(document.activeElement); return s.outlineStyle !== "none" || s.boxShadow !== "none"; }));
  await p.page.keyboard.press("Enter"); await p.page.waitForURL(`${g.url}/**`); await p.page.getByRole("button", { name: "Continue" }).focus(); await p.page.keyboard.press("Enter"); await p.until("You slept 7 h 10 min last night."); is("the yes can be reached", await tab(en("sleep.yes"))); await p.page.keyboard.press("Enter"); is("and given", (await p.until("I’ve written it down.")) && (await p.nights()).length === 1);
  const labels = await p.page.evaluate(() => [...document.querySelectorAll("main :is(button, a, select)")].filter((e) => !(e.getAttribute("aria-label") || e.textContent.trim() || e.labels?.length)).length); is("everything has a name", labels === 0, labels); await p.end(); }

{ // Only a built site has the helper that keeps pages for a day without signal. It must keep nothing of a night, and must not put a kept page in the place of a slow answer.
  const p = await person(); await p.page.goto(`${url}/home`); const helper = await p.page.waitForFunction(() => navigator.serviceWorker?.controller, null, { timeout: 20_000 }).then(() => true, () => false);
  if (!helper) console.log("\nnot here  the helper for days without signal: only a built site has it");
  else {
    console.log("\nWith the helper for days without signal"); await p.read("usual"); is("the night comes through it", (await p.h1()) === "You slept 7 h 10 min last night.", await p.h1()); await p.press(en("sleep.no")); await p.until(en("sleep.none"));
    const back = p.back; g.slow = 4500; await p.read("usual"); g.slow = 0; is("also when Google takes longer than the helper waits for a page", (await p.h1()) === "You slept 7 h 10 min last night.", await p.h1()); await p.press(en("sleep.no")); await p.until(en("sleep.none"));
    const kept = await p.page.evaluate(async () => { const all = []; for (const n of await caches.keys()) for (const r of await (await caches.open(n)).keys()) all.push([r.url, /taal-pages/.test(n) ? await (await (await caches.open(n)).match(r)).text() : ""]); return all; });
    is("it kept none of the addresses to Google and back, and no night", !kept.some(([u, t]) => /api\/sleep|[?&](code|state)=/.test(u) || /\b430\b|"minutes"|"is":"night"/.test(t)) && Boolean(back), kept.map(([u]) => u).filter((u) => /sleep/.test(u)));
    if (!kept.some(([u]) => u === `${url}/sleep`)) console.log("not here  the page without signal: the helper hasn't kept it");
    else { await p.context.setOffline(true); await p.page.goto(`${url}/sleep`); is("without signal the page still opens, and says so", (await p.until(en("sleep.title"))) && (await p.text()).includes(en("sleep.offline")), await p.text()); await p.context.setOffline(false); }
    p.broke.splice(0, p.broke.length, ...p.broke.filter((b) => !/ERR_INTERNET_DISCONNECTED|ERR_FAILED|WebSocket|Failed to fetch/.test(b)));
  }
  await p.end(); }

if (looks) {
  mkdirSync(out, { recursive: true }); const LANGUAGES = Object.keys(W["sleep.title"]), only = flag("only", "").split(",").filter(Boolean);
  const fits = (page) => page.evaluate(() => { const wide = document.documentElement.scrollWidth - innerWidth, cut = [...document.querySelectorAll("main *, header *")].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 1 && (b.right > innerWidth + 1 || b.left < -1 || (["BUTTON", "A", "H1", "P", "DD", "DT", "SELECT"].includes(e.tagName) && getComputedStyle(e).display !== "inline" && e.scrollWidth > e.clientWidth + 1)); }).map((e) => `${e.tagName} ${e.textContent.slice(0, 30)}`); return wide > 0 || cut.length ? { wide, cut } : null; });
  const sizes = [[360, 640], [390, 844], [1440, 810]]; let seen = 0;
  for (const language of only.length ? only : LANGUAGES) for (const size of sizes) for (const light of ["dark", "light"]) {
    if (light === "light" && size[0] === 360) continue;
    const p = await person({ size, light, language }), shot = async (what) => { await p.page.waitForTimeout(size[0] === 1440 ? 900 : 500); const f = await fits(p.page); seen++; if (f) is(`${language} ${size.join("x")} ${light} ${what} fits`, false, f); if (["en", "ta", "ml", "hi"].includes(language)) await p.page.screenshot({ path: `${out}/${language}-${size[0]}-${light}-${what}.jpg`, type: "jpeg", quality: 80, fullPage: size[0] < 1000 }); };
    await p.page.goto(`${url}/sleep`); await p.page.locator('a[href="/api/sleep/google"]').waitFor(); await shot("start"); await p.read("usual"); await shot("found"); await p.page.locator("main button").nth(1).click(); await p.page.locator("main select").first().waitFor(); await shot("length");
    await p.page.locator("main select").first().selectOption("5"); await p.page.locator("main button[type=submit]").click(); await p.page.locator('main a[href="/home#today"]').waitFor(); await shot("kept"); await p.read("usual"); await shot("both"); await p.read("before"); await shot("older");
    if (size[0] === 360) { await p.read("usual", { ticked: false }); await shot("unticked"); g.keeps = true; await p.read("not_linked"); await shot("left"); g.tokens.clear(); }
    if (p.broke.length || g.problems.length) is(`${language} ${size} nothing broke`, false, [p.broke, g.problems]); await p.context.close();
  }
  is(`${seen} pages looked at, and every word fits`, !bad.some((b) => b.endsWith("fits")));
}
await browser.close(); await g.stop(); console.log(bad.length ? `\n${bad.length} not right` : "\nall right"); process.exitCode = bad.length ? 1 : 0;
