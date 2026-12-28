// The plan made again, a workout done again, and three easy minutes after some days away. With a made-up person whose days are written straight into the browser.
// node tests/plan.mjs <url> [folder for pictures] [tall: only the screens in Tamil and Malayalam]     NEXT_PUBLIC_TAAL_REPLAN and NEXT_PUBLIC_TAAL_WELCOME have to be on there.
import { mkdirSync, readFileSync } from "node:fs";
import { openBrowser, settle, windowFor } from "./pictures.browser.mjs";
const [url = "http://127.0.0.1:3310", folder, only = ""] = process.argv.slice(2), bad = [];
if (folder) mkdirSync(folder, { recursive: true });
const is = (what, ok, more = "") => { console.log(ok ? "ok       " : "NOT RIGHT", what, ok ? "" : more); if (!ok) bad.push(what); };
const browser = await openBrowser(), kept = await settle(browser, url), SIZES = [[390, 844, "dark"], [1440, 810, "light"]];
const day = (n) => new Date(Date.now() - n * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
/** A window of the made-up person. `change` runs on what the browser holds, before the page opens. */
async function open([width, height, colorScheme], path, change, language = "en") {
  const context = await windowFor(browser, url, { viewport: { width, height }, colorScheme, reducedMotion: "reduce", timezoneId: "Asia/Kolkata", storageState: kept }), page = await context.newPage(); page.setDefaultTimeout(25_000);
  await context.addInitScript((l) => { localStorage.setItem("taal.language", l); addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = "nextjs-portal{display:none}"; document.head.append(s); }); }, language);
  if (change) { await page.goto(`${url}/you`); await page.locator("#row-goal").waitFor(); await page.evaluate(past, change); }
  await page.goto(url + path); return { page, close: () => context.close(), shot: async (name) => { if (folder) { await page.waitForTimeout(2500); await page.screenshot({ path: `${folder}/${name}-${width}-${language}.png` }); } } };
}
/** What the device would hold if setup had been done weeks ago, with these logs, and with the plan's first days already gone by. */
const past = async ({ logs, begun, days }) => {
  const db = await new Promise((ok) => { const r = indexedDB.open("taal"); r.onsuccess = () => ok(r.result); }), all = (t) => new Promise((ok) => { const q = db.transaction(t).objectStore(t).getAll(); q.onsuccess = () => ok(q.result); });
  const kept = await all("kept"), plan = await all("plan"), person_id = JSON.stringify(kept.find((x) => x.key === "person")).match(/[0-9a-f-]{36}/)[0], t = db.transaction(["lines", "kept", "plan"], "readwrite"), back = (d, n) => new Date(Date.parse(d) - n * 864e5).toISOString().slice(0, 10);
  for (const l of logs) t.objectStore("lines").add({ id: crypto.randomUUID(), person_id, made_at: `${l.day}T12:00:00.000Z`, happened_at: `${l.day}T12:00:00.000Z`, replaces: null, gone: false, source: "coach", sure: "said", ...l });
  const p = kept.find((x) => x.key === "profile"); p.value.ready_at = begun; t.objectStore("kept").put(p); for (const i of plan) t.objectStore("plan").put({ ...i, day: back(i.day, days) }); await new Promise((ok) => { t.oncomplete = ok; }); db.close();
};
const sets = (d, move, n) => Array.from({ length: n }, () => ({ kind: "set", day: d, data: { move, card_version: 1, reps: 8 } }));

async function week(size) {
  const w = await open(size, "/week"), { page } = w, at = `${size[0]}`;
  await page.getByRole("button", { name: "Make my plan again" }).click();
  const yes = page.getByRole("button", { name: "Yes, use the new one" });
  is(`${at}: with nothing changed there is nothing to say yes to`, await yes.isDisabled());
  await page.getByRole("group", { name: "Days a week" }).getByRole("button", { name: "2", exact: true }).click(); await page.getByRole("group", { name: "Minutes on those days" }).getByRole("button", { name: "10", exact: true }).click();
  is(`${at}: old and new stand beside each other, and what is new is marked`, (await page.locator("table [data-other]").count()) > 0 && (await page.locator("table thead th").allInnerTexts()).join() === "Now,New");
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); is(`${at}: nothing is wider than the screen`, wide <= 0, `${wide}px`);
  await page.locator("table").scrollIntoViewIfNeeded(); await w.shot("again");
  const next = (await page.locator("table tbody td:last-child").allInnerTexts()).map((t) => t.split("\n")[0]);
  await yes.click(); await page.getByRole("heading", { name: "Your week." }).waitFor();
  const now = await page.locator("ol li > button span").allInnerTexts(); is(`${at}: after the yes the week is the new one`, next.every((n) => now.includes(n)), `${next.join(" / ")} | ${now.join(" / ")}`);
  await page.getByRole("button", { name: "Undo" }).click(); await page.waitForTimeout(500);
  await page.goto(`${url}/you`); is(`${at}: undo puts the days and minutes back too`, (await page.locator("#row-time").innerText()).includes("4") && (await page.locator("#row-time").innerText()).includes("20"), await page.locator("#row-time").innerText());
  await page.goto(`${url}/you#about`); await page.getByRole("button", { name: "I'd rather not say" }).waitFor();
  const [a, b] = await page.locator("fieldset label, fieldset > button").evaluateAll((all) => all.map((x) => x.getBoundingClientRect()).map((r) => [Math.round(r.width), Math.round(r.height)])); is(`${at}: not saying a weight is as large as saying it`, a.join() === b.join(), `${a} ${b}`);
  await w.shot("weight"); await page.goto(`${url}/you#food`); await page.getByRole("button", { name: "Peanuts" }).click(); await page.waitForTimeout(400);
  is(`${at}: an allergy can be tapped`, (await page.locator("#row-food > button").innerText()).includes("no Peanuts") || (await page.locator("#row-food > button").innerText()).toLowerCase().includes("peanuts"));
  await w.shot("allergy"); await w.close();
}
async function back(size) {
  const at = `${size[0]}`, w = await open(size, "/home", { begun: `${day(20)}T08:00:00.000Z`, days: 5, logs: [...sets(day(9), "squat", 2), ...sets(day(9), "push_up", 1)] }), { page } = w;
  await page.getByText("Good to see you. Three easy minutes?").waitFor(); const words = await page.locator("main").innerText();
  is(`${at}: someone who comes back is greeted, and nothing is said about the days between`, !/missed|written down|days ago|away|since/i.test(words), words.slice(0, 300)); await w.shot("back");
  await page.getByRole("link", { name: "Start", exact: true }).first().click(); await page.getByRole("heading", { name: "Three easy minutes" }).waitFor();
  is(`${at}: three easy minutes hold two light movements and a breath`, (await page.locator("ol li").count()) === 3, await page.locator("ol").innerText()); await w.shot("easy");
  await page.goto(`${url}/move/now?do=no_such_move`); const no = page.getByRole("heading", { name: /^(Not this one, today|Something slipped)\.$/ }); await no.waitFor(); is(`${at}: a link to a movement we don't have says so, and doesn't break`, /^Not/.test(await no.innerText()), await no.innerText());
  await page.goto(`${url}/progress`); await page.getByRole("heading", { name: "Workouts you finished" }).waitFor(); await page.getByRole("link", { name: "Do this again" }).first().scrollIntoViewIfNeeded(); await w.shot("finished");
  await page.getByRole("link", { name: "Do this again" }).first().click(); await page.waitForURL("**/move/now?again=*"); const start = page.getByRole("button", { name: "Start", exact: true });
  await start.waitFor(); is(`${at}: the same workout is there again`, /squat/i.test(await page.locator("ol").innerText()) && /push/i.test(await page.locator("ol").innerText()), await page.locator("ol").innerText()); await w.close();
}
/** The same screens in a language with tall letters: nothing may be wider than the screen, or cut. */
async function tall(size, l) {
  const at = `${size[0]} ${l}`, with_ = { begun: `${day(20)}T08:00:00.000Z`, days: 5, logs: [...sets(day(9), "squat", 2), ...sets(day(9), "push_up", 1)] }, w = await open(size, "/home", with_, l), { page } = w;
  const fits = async (name) => { const r = await page.evaluate(() => ({ wide: document.documentElement.scrollWidth - innerWidth, cut: [...document.querySelectorAll("main button, main a, main legend, main p, main h1, main h2")].filter((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== "visible").map((e) => `${e.innerText.slice(0, 40)} ${e.scrollWidth} in ${e.clientWidth}, ${getComputedStyle(e).padding}`) })); is(`${at}: ${name} fits`, r.wide <= 0 && !r.cut.length, JSON.stringify(r)); await w.shot(name); };
  await page.locator('a[href^="/move/now?easy"]').first().waitFor(); await page.waitForTimeout(600); await fits("back");
  await page.goto(`${url}/move/now?easy`); await page.locator("ol li").first().waitFor(); await fits("easy");
  await page.goto(`${url}/progress`); const again = page.locator('a[href*="again="]').first(); await again.scrollIntoViewIfNeeded(); await fits("finished"); await w.close();
  const p = await open(size, "/week", null, l); await p.page.locator("main button").filter({ hasText: MAKE[l] }).click(); await p.page.locator("table").scrollIntoViewIfNeeded(); const wide = await p.page.evaluate(() => document.documentElement.scrollWidth - innerWidth); is(`${at}: the two plans fit`, wide <= 0, `${wide}px`); await p.shot("again"); await p.close();
}
const MAKE = Object.fromEntries(["ta", "ml"].map((l) => [l, JSON.parse(readFileSync(new URL("../content/words/new/plan.json", import.meta.url), "utf8"))["plan.again"]?.[l]]));
await Promise.all([...(only ? [] : SIZES).flatMap((s) => [week(s), back(s)]), tall(SIZES[0], "ml"), tall([360, 640, "dark"], "ta")].map((p) => p.catch((e) => { bad.push(e.message); console.log("FAILED", e.message.split("\n").slice(0, 3).join(" ")); })));
await browser.close(); console.log(bad.length ? `${bad.length} not right` : "all right"); process.exitCode = bad.length ? 1 : 0;
