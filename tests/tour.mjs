// "Try the demo": from the first page through all seven stops to the end, by tap and by key, in three languages. It costs nothing, keeps nothing and never gets stuck.
// node tests/tour.mjs <url> [folder for pictures]     NEXT_PUBLIC_TAAL_TOUR has to be on there.
import { mkdirSync, readFileSync } from "node:fs";
import { openBrowser, settle, windowFor } from "./pictures.browser.mjs";
const args = process.argv.slice(2).filter((a) => !a.startsWith("--base")), [first = "http://127.0.0.1:3310", folder] = args, url = first.replace("--url=", ""), bad = [], lines = [];
if (folder) mkdirSync(folder, { recursive: true });
const is = (what, ok, more = "") => { lines.push(what); console.log(ok ? "ok       " : "NOT RIGHT", what, ok ? "" : String(more).slice(0, 400)); if (!ok) bad.push(what); };
const json = (f) => JSON.parse(readFileSync(new URL(`../content/words/${f}.json`, import.meta.url), "utf8")), W = json("new/tour"), F = json("new/front"), C = Object.fromEntries(["en", "hi", "ta"].map((l) => [l, json(l)]));
const STOPS = ["ask", "wrong", "sees", "say", "lighter", "plate", "buddy"];
/** Everything our server may be asked on the way. These come from files and cost nothing. Anything else under /api is a mistake, whatever it is. */
const FREE = /^\/api\/(cards|food)\//;
const browser = await openBrowser(), kept = await settle(browser, url);

async function open([width, height, colorScheme], language, { cut, more } = {}) {
  const context = await windowFor(browser, url, { viewport: { width, height }, colorScheme, hasTouch: width < 700, storageState: kept, ...more }), page = await context.newPage(); page.setDefaultTimeout(25_000);
  await context.addInitScript((l) => { localStorage.setItem("taal.language", l); addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = "nextjs-portal{display:none}"; document.head.append(s); }); }, language);
  if (cut) await context.route((u) => u.pathname.startsWith("/api/") && !FREE.test(u.pathname), (r) => r.abort());
  const asked = [], wrong = [], voices = []; let walking = false;
  page.on("request", (r) => { const p = new URL(r.url()).pathname; if (walking && p.startsWith("/api/") && !FREE.test(p)) asked.push(`${r.method()} ${p}`); });
  page.on("response", (r) => { const p = new URL(r.url()).pathname; if (/^\/lines\/.*\.mp3$/.test(p)) voices.push(`${r.status()} ${p}`); if (r.status() >= 400) wrong.push(`${r.status()} ${p}`); });
  page.on("console", (m) => { if (m.type() === "error" && !(cut && /ERR_FAILED/.test(m.text()))) wrong.push(`${m.text()} ${m.location().url}`); }); page.on("pageerror", (e) => wrong.push(String(e)));
  return { context, page, asked, wrong, voices, walk: () => { walking = true; }, shot: async (name) => { if (folder) { await page.waitForTimeout(1500); await page.screenshot({ path: `${folder}/${width}-${language}-${name}.png` }); } } };
}
/** What this device keeps for the visitor, in the store and beside it, and whether anything of an example is there. */
const theirs = (page) => page.evaluate(async () => {
  const names = (await indexedDB.databases()).map((d) => d.name).sort(), out = { names, flag: sessionStorage.getItem("taal.example"), beside: { ...localStorage } };
  for (const name of names) { const db = await new Promise((ok) => { const r = indexedDB.open(name); r.onsuccess = () => ok(r.result); }); for (const t of [...db.objectStoreNames].sort()) out[`${name}.${t}`] = await new Promise((ok) => { const q = db.transaction(t).objectStore(t).getAll(); q.onsuccess = () => ok(q.result); }); db.close(); }
  return JSON.stringify(out);
});
const fits = (page) => page.evaluate(() => {
  const out = [], bar = document.querySelector("main nav").parentElement.getBoundingClientRect(); if (document.documentElement.scrollWidth > innerWidth) out.push("wider than the screen"); if (bar.bottom > innerHeight + 1) out.push("the way on is off the screen");
  for (const e of document.querySelectorAll("main button, main a, main h1, main p, main small, main li")) { const r = e.getBoundingClientRect(); if (r.width > 1 && !e.closest("[aria-hidden], .unseen") && (r.left < -1 || r.right > innerWidth + 1)) out.push(e.textContent.slice(0, 30)); } return out;
});

async function walk(size, language, o = {}) {
  const at = `${size[0]} ${language}${o.cut ? " cut off" : ""}`, w = await open(size, language, o), { page } = w, say = (k, b = {}) => Object.entries(b).reduce((t, [a, v]) => t.replace(`{${a}}`, v), (W[k] ?? F[k])[language]), next = page.getByRole("button", { name: C[language]["setup.next"], exact: true }), heading = page.locator("h1");
  await page.goto(url); const button = page.locator("article").first().getByRole("link", { name: say("tour.try") }); await button.waitFor(); await page.waitForTimeout(700);
  const box = await button.boundingBox(); is(`${at}: the first page has "Try the demo" as a button on its first screen`, box && box.height >= 44 && box.y + box.height <= size[1], JSON.stringify(box));
  const before = await theirs(page); w.walk(); const began = Date.now(); await button.click(); await page.waitForURL("**/demo");
  const title = (s) => say(`tour.${s}.title`, { name: say("example.friend") }), spots = new Set(); let spot;
  for (const [i, s] of STOPS.entries()) {
    await page.waitForFunction((t) => document.querySelector("h1")?.textContent === t, title(s)); const told = await page.locator("main [role=status].unseen").innerText().catch(() => "");
    if (s === "ask") {
      const q = page.getByRole("button", { name: say("tour.ask.you") }); if (!o.quick) { await page.waitForTimeout(2500); await q.click(); await page.locator("main [class*=answer]").first().waitFor(); for (let t = 0; t < 40 && !w.voices.length; t++) await page.waitForTimeout(200); await page.waitForTimeout(1200); is(`${at}: the question is answered with a recording`, w.voices.some((v) => v.startsWith("20") && v.includes(`/lines/${language}/`)), w.voices.join()); }
    }
    if (s === "sees" && !o.quick) { await page.waitForFunction(() => /[1-9]/.test(document.querySelector("main b[data-lit]")?.textContent ?? "")); is(`${at}: the recording says what it is, and is counted`, (await page.locator("main").innerText()).includes(say("tour.sees.mark"))); await page.waitForTimeout(2300); }
    if (s === "say") { await page.locator("#today li[data-done]").nth(2).waitFor(); is(`${at}: one sentence becomes three lines`, (await page.locator("#today li[data-done]").count()) === 3); await page.waitForTimeout(o.quick ? 0 : 2600); }
    if (s === "lighter") { await page.locator("main table tbody tr").first().waitFor(); is(`${at}: the old and the new side by side, and why`, (await page.locator("main table tbody tr").count()) >= 2 && /5/.test(await page.locator("main aside").innerText())); }
    if (s === "plate") { await page.locator("main input[type=checkbox]").first().waitFor(); is(`${at}: the dishes and what to buy`, (await page.locator("main [aria-pressed]").count()) >= 2); }
    if (s === "buddy") { await page.locator("main [class*=screen]").first().waitFor(); is(`${at}: his side is drawn`, (await page.locator("main [class*=screen]").first().innerText()).includes(say("example.name")));
      // with the closer buddy on: nothing of her night is there before her own tick, her sleep and nothing else after it, and it goes with the tick
      const tick = page.locator("main [role=switch]"), night = page.locator("main [data-part]"), never = async () => (await page.locator("main p[class*=never]").innerText()).trim();
      if (await tick.count()) {
        const none = await night.count(), was = await never(); await page.locator("main label:has([role=switch])").click(); await night.first().waitFor();
        is(`${at}: her tick shows him her sleep, and nothing else`, none === 0 && (await night.count()) === 1 && (await night.getAttribute("data-part")) === "sleep" && /5|५|௫/.test(await night.innerText()) && (await never()) !== was);
        await page.locator("main label:has([role=switch])").click(); await night.first().waitFor({ state: "detached" }); is(`${at}: without the tick it is gone`, (await never()) === was);
      } }
    const out = await fits(page); if (out.length || !told) is(`${at}: stop ${i + 1} fits and is said aloud`, false, out.join("; ") || "nothing said"); await w.shot(`${i + 1}-${s}`); spot = await next.boundingBox(); spots.add([spot.x, spot.y, spot.width, spot.height].map(Math.round).join(" ")); await next.click();
  }
  await page.waitForFunction((t) => document.querySelector("h1")?.textContent === t, title("end")); await w.shot("8-end");
  // whoever taps twice on the same spot is never led back
  await page.mouse.click(spot.x + spot.width / 2, spot.y + spot.height / 2); await page.waitForTimeout(300); is(`${at}: Next stands in one place on all stops, and on the last page there is nothing`, spots.size === 1 && (await heading.textContent()) === title("end"), [...spots].join(" | "));
  is(`${at}: walked to the end`, (await page.getByRole("link", { name: say("example.yours") }).getAttribute("href")) === "/setup" && (await page.getByRole("link", { name: say("tour.end.look") }).getAttribute("href")) === "/example", await heading.innerText()); console.log(`          in ${Math.round((Date.now() - began) / 1000)} s`);
  await page.getByRole("link", { name: say("tour.leave") }).click(); await page.waitForURL(`${url}/`); await page.locator("article h1").first().waitFor(); const after = await theirs(page);
  is(`${at}: leaving leads to the first page and leaves nothing behind`, after === before, `${before.slice(0, 200)} / ${after.slice(0, 200)}`);
  is(`${at}: nothing was asked that costs`, !w.asked.length, w.asked.join("; ")); is(`${at}: no error in the console`, !w.wrong.length, w.wrong.join("; ")); await w.context.close();
}
/** The keyboard, a reload in the middle, the browser's own way back, odd addresses, and stops that nobody waited for. */
async function hand(size) {
  const at = `${size[0]}`, w = await open(size, "en"), { page } = w, stop = () => page.locator("[data-stop]").getAttribute("data-stop"); w.walk(); await page.goto(`${url}/demo`); await page.locator("h1").waitFor(); await page.waitForTimeout(800);
  await page.keyboard.press("ArrowRight"); await page.keyboard.press("ArrowRight"); is(`${at}: the arrow keys go on`, (await stop()) === "sees"); await page.keyboard.press("ArrowLeft"); is(`${at}: and back`, (await stop()) === "wrong");
  await page.getByRole("button", { name: "Next", exact: true }).focus(); await page.keyboard.press("Enter"); await page.keyboard.press("Enter"); is(`${at}: Enter goes on, and stays on the button`, (await stop()) === "say" && (await page.evaluate(() => document.activeElement?.textContent)) === "Next");
  await page.reload(); await page.locator("h1").waitFor(); await page.waitForFunction(() => document.querySelector("[data-stop]").dataset.stop === "say").catch(() => {}); is(`${at}: a reload goes on at the same stop`, (await stop()) === "say", await stop());
  await page.goBack(); await page.waitForTimeout(300); is(`${at}: the browser's Back goes one stop back`, (await stop()) === "sees", await stop());
  for (let i = 0; i < 12; i++) await page.keyboard.press("ArrowRight"); is(`${at}: twelve quick keys end at the end`, (await stop()) === "end"); is(`${at}: the heading has the keyboard where Next is gone`, (await page.evaluate(() => document.activeElement?.tagName)) !== "BODY");
  for (let i = 0; i < 12; i++) await page.keyboard.press("ArrowLeft"); is(`${at}: and twelve back at the first`, (await stop()) === "ask");
  for (const odd of ["#0", "#99", "#words"]) { await page.goto(`${url}/demo${odd}`); await page.reload(); await page.locator("h1").waitFor(); is(`${at}: ${odd} opens the first stop`, (await stop()) === "ask"); }
  await page.goto(`${url}/demo#8`); await page.reload(); await page.getByRole("link", { name: "Look around on your own" }).click(); await page.waitForURL("**/example"); await page.goBack(); await page.waitForFunction(() => document.querySelector("[data-stop]")?.dataset.stop === "end"); is(`${at}: back from the example is the end of the walk`, true);
  is(`${at}: no error in the console`, !w.wrong.length, w.wrong.join("; ")); await w.context.close();
}
/** With nothing at all from our server, and for whoever asked for less movement. */
async function poor() {
  const w = await open([390, 844, "light"], "en", { more: { reducedMotion: "reduce" } }), { page } = w; await page.goto(`${url}/demo`); await page.locator("h1").waitFor(); await w.context.route((u) => u.pathname.startsWith("/api/"), (r) => r.abort()); await page.reload(); await page.locator("h1").waitFor();
  for (let i = 0; i < 7; i++) { await page.waitForTimeout(250); await page.getByRole("button", { name: "Next", exact: true }).click(); } is("no answer from the server at all: Next still leads to the end", (await page.locator("[data-stop]").getAttribute("data-stop")) === "end"); await w.context.close();
}
const phone = [390, 844, "dark"], laptop = [1280, 720, "light"], say = (name) => (e) => is(`${name}: ran to its end`, false, String(e).split("\n").slice(0, 4).join(" "));
await walk(phone, "en").catch(say("phone")); await walk(laptop, "en").catch(say("laptop"));
for (const l of ["hi", "ta"]) { await walk(phone, l).catch(say(`phone ${l}`)); await walk(laptop, l).catch(say(`laptop ${l}`)); }
await walk(phone, "en", { cut: true, quick: true }).catch(say("cut off")); await hand(laptop).catch(say("keys")); await hand(phone).catch(say("keys on a phone")); await poor().catch(say("no server"));
await browser.close(); console.log(bad.length ? `${bad.length} not right: ${bad.join("; ")}` : `all right, ${lines.length} checks`); process.exit(bad.length ? 1 : 0);
