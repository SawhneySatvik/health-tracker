// The flows, tapped through as somebody new would: node tests/flows.mjs http://127.0.0.1:3320 [first start set pages after]
// It needs a build with the flows, the story and the body switched on. Nothing real stands behind it.
import { readFileSync } from "node:fs";
import { openBrowser, settle, windowFor } from "./pictures.browser.mjs";

const url = process.argv[2] ?? "http://127.0.0.1:3320", only = process.argv.slice(3), W = JSON.parse(readFileSync("content/words/en.json", "utf8")), F = JSON.parse(readFileSync("content/words/new/flows.json", "utf8")), CARDS = await (await fetch(`${url}/api/cards/en`)).json(), FIRST = (CARDS.cards ?? CARDS).find?.((x) => x.id === "squat") ?? CARDS.squat, f = (k) => F[k].en;
const b = await openBrowser(), state = await settle(b, url), SIZES = [["phone", 390, 844], ["laptop", 1440, 900]]; let bad = 0;
const is = (what, ok, saw = "") => { if (!ok) bad++; console.log(ok ? "ok  " : "NOT ", what, ok ? "" : saw); };
const open = async (width, height, at, { known = true, listen = "no", lang = "en" } = {}) => {
  const tall = width < 700, c = await windowFor(b, url, { ...(known && { storageState: state }), viewport: { width, height }, hasTouch: tall, isMobile: tall });
  await c.addInitScript(([l, m]) => { localStorage.setItem("taal.language", l); if (m) localStorage.setItem("taal.listen", m); }, [lang, listen]);
  const p = await c.newPage(), wrong = []; p.on("pageerror", (e) => wrong.push(String(e).slice(0, 160))); await p.goto(url + at); return { c, p, wrong };
};
const button = (p, name) => p.getByRole("button", { name, exact: true }).first(), mains = (p) => p.evaluate(() => [...document.querySelectorAll('[class*="_main"]')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.height && getComputedStyle(e).visibility !== "hidden" && !e.closest("[inert]"); }).map((e) => e.textContent.trim()));
const part = async (name, does) => { if (only.length && !only.includes(name)) return; await Promise.all(SIZES.map(async ([size, w, h]) => { try { await does(size, w, h); } catch (e) { is(`${size}: ${name} ran to its end`, false, String(e).slice(0, 900)); } })); };

await part("first", async (size, w, h) => {
  const { c, p, wrong } = await open(w, h, "/", { known: false, listen: null });
  await p.getByRole("link", { name: W["first.try"] }).first().click({ timeout: 30_000 }); await button(p, W["try.no"]).click({ timeout: 40_000 });
  await p.locator('[role="dialog"][data-in]').waitFor({ timeout: 20_000 }); await p.getByText(W["coach.speaking"], { exact: true }).waitFor({ timeout: 20_000 });
  is(`${size}: a talking body after two taps, with no account and no question from the browser`, wrong.length === 0, wrong.join("; ")); await c.close();
});
await part("start", async (size, w, h) => {
  const { c, p } = await open(w, h, "/home", { listen: null }); const go = p.getByRole("link", { name: W["home.go.start"], exact: true }).first(); await go.waitFor({ timeout: 30_000 });
  is(`${size}: home has one main button`, (await mains(p)).length === 1, (await mains(p)).join(", ")); is(`${size}: the week is one tap from home`, await p.getByRole("link", { name: f("flows.week") }).count() === 1);
  await go.click(); await p.getByRole("dialog", { name: f("flows.listen.title") }).waitFor({ timeout: 40_000 }); is(`${size}: the microphone is explained before the browser asks`, true);
  await button(p, f("flows.listen.no")).click(); await p.locator('[role="dialog"][data-in]').waitFor({ timeout: 20_000 }); is(`${size}: and no is a good answer: the coach begins`, true);
  await p.goto(`${url}/home`); await p.getByRole("link", { name: W["home.go.start"], exact: true }).first().click({ timeout: 30_000 }); await p.locator('[role="dialog"][data-in]').waitFor({ timeout: 40_000 });
  is(`${size}: the second time one tap on home is enough, and nothing is asked`, !(await p.getByText(f("flows.listen.title")).count())); is(`${size}: a page loaded again does not begin by itself`, !p.url().includes("begin"), p.url()); await c.close();
});
await part("set", async (size, w, h) => {
  const { c, p, wrong } = await open(w, h, "/move/now?do=squat"); /* a hurried finger taps twice */ await button(p, W["move.start"]).dblclick({ timeout: 40_000 }); await button(p, W["move.go.next"]).click({ timeout: 20_000 });
  await button(p, W["try.go.stop"]).waitFor({ timeout: 20_000 }); const big = p.locator('[class*="_big"] b').first(); await big.waitFor({ timeout: 20_000 });
  const high = await big.evaluate((e) => parseFloat(getComputedStyle(e).fontSize)); is(`${size}: the count can be read from the mat`, high >= (w < 700 ? 130 : 144), `${high} px`);
  is(`${size}: one large button, and it stops`, (await mains(p)).join() === W["try.go.stop"], (await mains(p)).join(", ")); is(`${size}: nobody can end it by accident`, !(await button(p, f("flows.end")).isVisible().catch(() => false)) && !(await button(p, W["coach.done"]).isVisible().catch(() => false)));
  await button(p, W["try.go.stop"]).click(); await button(p, W["try.go.carry_on"]).waitFor({ timeout: 5_000 }); is(`${size}: stopped, there are two clear ways: on first, and out beside it`, (await mains(p)).join() === `${W["try.go.carry_on"]},${f("flows.end")}`, (await mains(p)).join(", "));
  await button(p, W["try.go.sign"]).click(); is(`${size}: 112 is there one tap after Something's wrong`, await p.locator('[role="dialog"] a[href="tel:112"]').first().isVisible());
  await button(p, W["try.go.back"]).click(); await button(p, W["try.go.lost"]).click(); await p.locator('[role="dialog"]').getByText(FIRST.say[FIRST.moments[0].id].action).first().waitFor({ timeout: 20_000 }); is(`${size}: "I don't get it" shows it once more, with its words`, true);
  await button(p, W["try.go.carry_on"]).click(); await button(p, W["try.go.stop"]).waitFor({ timeout: 5_000 }); await p.keyboard.press("Escape"); await p.waitForTimeout(900); is(`${size}: Escape stops first`, await button(p, W["try.go.carry_on"]).isVisible() && await button(p, f("flows.end")).isVisible());
  is(`${size}: no error on the way`, !wrong.length, wrong.join("; ")); await c.close();
});
await part("after", async (size, w, h) => {
  const { c, p, wrong } = await open(w, h, "/move/now?do=squat"); await button(p, W["move.start"]).click({ timeout: 40_000 }); await button(p, W["move.go.next"]).click({ timeout: 20_000 }); await p.locator('[class*="_big"] b').first().waitFor({ timeout: 20_000 }); await p.waitForTimeout(6_000);
  await button(p, W["move.go.done"]).click(); await button(p, W["move.go.ready"]).waitFor({ timeout: 15_000 }); await button(p, f("flows.end")).click(); await p.getByRole("heading", { name: W["move.after.early"] }).waitFor({ timeout: 15_000 });
  is(`${size}: it says one good thing that is true`, await p.getByText(f("flows.good.first")).isVisible()); is(`${size}: and what comes next`, await p.getByText(f("flows.next")).isVisible()); is(`${size}: with one main button`, (await mains(p)).length === 1, (await mains(p)).join(", ")); is(`${size}: no error on the way`, !wrong.length, wrong.join("; ")); await c.close();
});
await part("pages", async (size, w, h) => {
  const { c, p } = await open(w, h, "/home"), out = [];
  for (const at of ["/home", "/week", "/meals", ...((await fetch(`${url}/meals/list`)).ok ? ["/meals/list"] : []), "/move", "/move/now", "/you", "/progress", "/doctor", "/plate", "/calm", "/check", "/evening", "/sight", "/setup", "/account", "/example", "/film", "/try", "/"]) {
    await p.goto(url + at); const help = p.locator(`header button[aria-haspopup="dialog"]`).first(); try { await help.waitFor({ timeout: 20_000 }); } catch { out.push(`${at}: no help`); continue; } await p.waitForTimeout(500);
    const r = await help.boundingBox(); if (r.width < 44 || r.height < 44) out.push(`${at}: help is ${Math.round(r.width)}x${Math.round(r.height)}`); if (r.x + r.width > w) out.push(`${at}: help is off the page`);
    if (!["/home", "/", "/setup"].includes(at) && !(await p.locator(`header a[aria-label="${W["setup.back"]}"]`).count())) out.push(`${at}: no way back`);
    await help.click(); const sheet = p.locator("dialog[open]"); await sheet.waitFor({ timeout: 5_000 }); for (const n of ["112", "14416"]) if (!(await sheet.locator(`a[href="tel:${n}"]`).isVisible())) out.push(`${at}: no ${n}`); await p.keyboard.press("Escape"); if (await sheet.count()) out.push(`${at}: the sheet stays`);
    const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (wide > 0) out.push(`${at}: ${wide} px too wide`);
  }
  is(`${size}: help and a way back on every page, two taps to 112`, !out.length, out.join("; ")); await c.close();
});
// What a second newcomer and a second attempt to break it found, on home, in the week and in Help.
await part("found", async (size, w, h) => {
  const { c, p } = await open(w, h, "/week"), line = p.locator("#words li li > button[aria-expanded]").locator("visible=true"), pages = async () => { await line.first().waitFor({ timeout: 30_000 }); };
  await pages(); const full = await p.locator("#words > section > ol > li[data-open] > button > i").first().evaluate((e) => getComputedStyle(e).backgroundColor); is(`${size}: a day that is only open isn't drawn as done`, /, 0\)$|transparent/.test(full), full);
  await line.first().click(); await button(p, W["week.swap"]).click(); is(`${size}: from the other moves there is a way back`, await button(p, W["setup.back"]).isVisible()); await button(p, W["setup.back"]).click(); is(`${size}: and it leads to the four choices`, await button(p, W["week.shift"]).isVisible() && await button(p, W["week.out"]).isVisible());
  await button(p, W["week.shift"]).click(); await line.first().click(); await line.first().click(); is(`${size}: a line closed and opened again begins with the four choices`, await button(p, W["week.swap"]).isVisible());
  const low = await p.evaluate(() => [...document.querySelectorAll("#words button, #words a")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && getComputedStyle(e).visibility !== "hidden" && !e.closest("[inert]") && r.height < 43.5; }).map((e) => `${e.textContent.slice(0, 20)} ${Math.round(e.getBoundingClientRect().height)}`)); is(`${size}: all in the week can be hit with a thumb`, !low.length, low.join(", "));
  await p.goto(`${url}/you`); await p.locator("[id^=row-] > button").last().waitFor({ timeout: 30_000 }); await p.locator("#row-language > button").evaluate((e) => { e.scrollIntoView({ block: "end", behavior: "instant" }); e.click(); }); await p.waitForTimeout(700);
  const seen = await p.locator("#row-language").evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= -1 && r.bottom <= innerHeight + 1; }); is(`${size}: what a row opens is on the screen`, seen);
  await p.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" })); await p.waitForTimeout(500); const helps = p.getByRole("button", { name: f("flows.help"), exact: true }), top = await p.locator("header button[aria-haspopup=dialog]").first().evaluate((e) => e.getBoundingClientRect().bottom);
  if (top <= 0) { const n = await helps.evaluateAll((all) => all.filter((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.width >= 44; }).length); is(`${size}: Help goes along down a long page`, n === 1, String(n)); }
  // letters twice as large, as somebody with weak eyes sets them in the browser
  await p.goto(`${url}/home`); await p.locator("header button[aria-haspopup=dialog]").first().waitFor({ timeout: 30_000 }); const off = [];
  for (const [at, open] of [["/home", ""], ["/week", ""], ["/you", ""]]) { await p.goto(url + at); await p.locator("header button[aria-haspopup=dialog]").first().waitFor({ timeout: 30_000 }); await p.addStyleTag({ content: "html{font-size:200%!important}" }); await p.waitForTimeout(700); const r = await p.locator("header button[aria-haspopup=dialog]").first().boundingBox(); if (r.x < 0 || r.x + r.width > w) off.push(`${at}${open}: ${Math.round(r.x)}`); }
  is(`${size}: with letters twice as large Help stays on the page`, !off.length, off.join("; ")); await c.close();
  // after a danger sign the day is over, in the week too
  const o = await open(w, h, "/week"); await o.p.locator("#words li li > button[aria-expanded]").locator("visible=true").first().waitFor({ timeout: 30_000 });
  await o.p.evaluate(() => new Promise((ok, no) => { const q = indexedDB.open("taal"); q.onsuccess = () => { const db = q.result, t = db.transaction("kept", "readwrite"), s = t.objectStore("kept"), g = s.get("profile"); g.onsuccess = () => { const v = g.result; v.value.marks = [...(v.value.marks ?? []), { kind: "today_over", until: new Date(Date.now() + 36e5).toISOString() }]; s.put(v); }; t.oncomplete = () => { db.close(); ok(); }; t.onerror = () => no(t.error); }; }));
  await o.p.goto(`${url}/week`); await o.p.getByText(W["why.today_over"]).first().waitFor({ timeout: 30_000 }).then(() => is(`${size}: after a danger sign the week says that today is over`, true), () => is(`${size}: after a danger sign the week says that today is over`, false));
  is(`${size}: and today's lines can't be changed`, !(await o.p.locator("#words li[data-open] li > button[aria-expanded]").locator("visible=true").count())); is(`${size}: nor is a move added to it`, !(await o.p.locator("#words li[data-open]").getByRole("link", { name: W["week.add"], exact: true }).count())); await o.c.close();
});
await b.close(); console.log(bad ? `${bad} not as they should be` : "all as it should be"); process.exit(bad ? 1 : 0);
