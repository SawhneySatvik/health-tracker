// The plate with the real meal on it: every dish can be tapped, swapped, undone, logged and taken back, and the week makes a shopping list.
// node tests/meals.mjs [url]     The page has to be built with "meals" on. Nothing is spent.
import { openBrowser, settle, windowFor } from "./pictures.browser.mjs";

const url = process.argv[2] ?? "http://127.0.0.1:3310", browser = await openBrowser(), settled = await settle(browser, url);
let bad = 0; const is = (what, ok, more = "") => { if (!ok) bad++; console.log(`${ok ? "ok  " : "NOT "} ${what}${ok || !more ? "" : `: ${more}`}`); };
/** Asha says how tall and heavy they are, so that they get numbers. */
for (const o of settled.origins) for (const db of o.indexedDB ?? []) for (const s of db.stores) for (const r of s.records) { const v = r.value?.value; if (v?.setup && "birth_year" in v) Object.assign(v.setup, { height_cm: 168, weight_kg: 64, sex: "woman" }); }
const plain = () => { const old = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...more) { return kind.startsWith("webgl") ? null : old.call(this, kind, ...more); }; };
const open = async (o = {}) => {
  const { width = 1280, height = 720, before, ...more } = o, phone = width < 760, c = await windowFor(browser, url, { storageState: settled, viewport: { width, height }, isMobile: phone, hasTouch: phone, colorScheme: "dark", permissions: ["clipboard-read", "clipboard-write"], serviceWorkers: "block", ...more }), p = await c.newPage(), wrong = [], sent = [];
  await c.addInitScript(() => localStorage.setItem("taal.language", "en")); await before?.(c); p.on("pageerror", (e) => wrong.push(String(e))); p.on("request", (r) => { if (r.method() !== "GET") sent.push(`${r.method()} ${r.url()}`); });
  await p.goto(`${url}/meals`); await p.getByRole("button", { name: "Make my week" }).click({ timeout: 30_000 }); await p.getByRole("button", { name: "Dinner" }).click();
  const rows = p.locator("main ul li > button"), names = () => rows.allInnerTexts(), button = (name) => p.getByRole("button", { name, exact: true });
  const spots = async () => { await p.waitForFunction(() => document.querySelectorAll("[data-still][aria-hidden=true] > button").length === document.querySelectorAll("main ul li > button").length, null, { timeout: 15_000 }).catch(() => {}); await p.waitForTimeout(1800); return p.evaluate(() => [...document.querySelectorAll("[data-still][aria-hidden=true] > button")].map((x) => { const r = x.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, r.width]; })); };
  const change = async (press) => { const was = (await names()).join(); await press(); await p.waitForFunction((was) => [...document.querySelectorAll("main ul li > button")].map((e) => e.innerText).join() !== was, was, { timeout: 8_000 }).catch(() => {}); await p.waitForTimeout(400); return names(); };
  return { c, p, wrong, sent, rows, names, button, spots, change, tap: ([x, y]) => (phone ? p.touchscreen.tap(x, y) : p.mouse.click(x, y)) };
};
const part = async (name, does) => { try { await does(); } catch (e) { is(`${name}: ran to its end`, false, String(e).split("\n").slice(0, 3).join(" ")); } };

for (const [size, width, height] of [["phone", 390, 844], ["laptop", 1280, 720]]) await part(size, async () => {
  const { c, p, wrong, sent, rows, names, button, spots, change, tap } = await open({ width, height }), before = await names(), at = await spots();
  is(`${size}: every dish of the meal is on the plate`, at.length === before.length && at.every(([, , w]) => w > 40), JSON.stringify(at));
  for (const [i, s] of at.entries()) { await p.evaluate(() => scrollTo(0, 0)); await tap(s); await p.waitForTimeout(350); is(`${size}: a tap on the plate opens "${before[i]}"`, (await rows.nth(i).getAttribute("aria-expanded")) === "true" && (await p.locator("main [aria-expanded=true]").count()) === 1); }
  is(`${size}: it says what the dish has, and that it is an estimate`, await p.getByText(/^About \d+ to \d+ kcal and \d+ to \d+ g of protein\. An estimate/).isVisible());
  const last = before.length - 1, swapped = await change(() => button("Swap").click()); is(`${size}: a side dish is swapped alone`, swapped[last] !== before[last] && swapped.slice(0, last).join() === before.slice(0, last).join(), swapped.join(", "));
  is(`${size}: Undo brings it back`, (await change(() => button("Undo").click())).join() === before.join());
  await rows.first().click(); const other = await change(() => button("Swap").click()); is(`${size}: the main dish brings another meal`, other[0] !== before[0], other.join(", ")); is(`${size}: which is still open`, (await rows.first().getAttribute("aria-expanded")) === "true");
  await button("I ate this").click(); await button("Eaten").first().waitFor(); is(`${size}: one dish is logged by itself, and nothing can be swapped after that`, (await p.locator("main li[data-logged]").count()) === 1 && !(await button("Swap").count()) && !(await button("Another meal").count()) && !(await button("Undo").count()));
  await button("I ate all of it").click(); await p.waitForTimeout(500); is(`${size}: the rest is logged with one tap`, (await p.locator("main li[data-logged]").count()) === other.length);
  await button("Eaten").last().click(); await p.waitForTimeout(500); is(`${size}: and taken back`, !(await p.locator("main li[data-logged]").count()));
  await p.getByRole("link", { name: "Shopping list" }).click(); await p.waitForURL("**/meals/list"); const boxes = p.getByRole("checkbox"); await boxes.first().waitFor({ timeout: 15_000 }); is(`${size}: the list has more than a few things, with amounts`, (await boxes.count()) > 12 && /\d+ (g|kg)/.test(await p.locator("main").innerText()));
  await boxes.nth(1).focus(); await p.keyboard.press("Space"); await p.reload(); await boxes.first().waitFor({ timeout: 15_000 }); is(`${size}: a tick is still there after the page is loaded again`, await boxes.nth(1).isChecked());
  const name = (await p.locator("main label > span").nth(1).innerText()).trim(), first = (await p.locator("main label > span").first().innerText()).trim();
  await p.evaluate(() => { Object.defineProperty(Navigator.prototype, "share", { configurable: true, value: async (o) => { window.shared = o.text; } }); }); await button("Share the list").click(); await p.waitForTimeout(300); const text = await p.evaluate(() => window.shared); is(`${size}: what is shared is the list without what is ticked`, text?.includes(first) && !text.split("\n").some((l) => l.startsWith(`${name}:`) || l === name), text);
  await p.evaluate(() => { delete Navigator.prototype.share; }); await button("Share the list").click(); await p.getByText("Copied.").waitFor({ timeout: 5_000 }); is(`${size}: where nothing can be shared it is copied`, (await p.evaluate(() => navigator.clipboard.readText())) === text);
  await p.goBack(); await p.waitForURL("**/meals"); is(`${size}: Back leads to the plate`, await rows.first().waitFor({ timeout: 10_000 }).then(() => true, () => false)); is(`${size}: nothing was sent anywhere, and nothing broke`, !sent.length && !wrong.length, [...sent, ...wrong].join("; ")); await c.close();
});
await part("no 3D", async () => { const { c, p, rows, spots, tap, wrong } = await open({ before: (c) => c.addInitScript(plain) }), at = await spots(); await tap(at[0]); await p.waitForTimeout(300); is("no 3D: the plate is there as a plain picture, and can be tapped", (await p.locator(".field > canvas.flat").count()) === 1 && (await rows.first().getAttribute("aria-expanded")) === "true" && !wrong.length, wrong.join("; ")); await c.close(); });
await part("no pictures", async () => { const { c, p, rows, button, wrong } = await open({ before: (c) => c.route("**/food/*.avif", (r) => r.abort()) }); await rows.last().click(); await button("Swap").click(); await button("Undo").waitFor({ timeout: 8_000 }); is("no pictures: the list does all of it alone, and nobody is told to tap a plate that isn't there", !(await p.getByText("Tap a dish on the plate").count()) && !wrong.length, wrong.join("; ")); await c.close(); });
await browser.close(); console.log(bad ? `\n${bad} things did not hold.` : "\nEverything held."); process.exit(bad ? 1 : 0);
