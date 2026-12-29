// Opens the app once, closes it, cuts the signal, and opens every page from nothing. Then a lesson, which has to start and speak.
// Needs a built app (while building, nothing is kept on the device on purpose). Costs nothing.
//
//   node tests/offline.mjs [http://127.0.0.1:3320]
import { openBrowser, settle, windowFor } from "./pictures.browser.mjs";

const url = process.argv[2] ?? "http://127.0.0.1:3320", browser = await openBrowser(), c = await windowFor(browser, url, { storageState: await settle(browser, url) }); let missed = 0;
const check = (what, held, seen = "") => { if (!held) missed++; console.log(`  ${held ? "yes" : "NO "}  ${what}${held ? "" : `\n         saw: ${seen.replace(/\n+/g, " / ").slice(0, 300)}`}`); };
/** Words that only that page has, so that another page shown in its place is noticed. */
const PAGES = { "/": /Try one minute/, "/account": /can’t be reached|Signing in isn’t ready|same days on every device/, "/home": /Move[\s\S]*Food[\s\S]*Mind[\s\S]*Health/, "/move": /Legs[\s\S]*Yoga/, "/move/now": /Floor press/, "/week": /Mon|Tue|Wed|Thu|Fri|Sat|Sun/, "/meals": /meal|week/i, "/plate": /What’s on the plate\?/, "/progress": /Your rhythm/, "/pain": /Where does it hurt\?/, "/calm": /Wind down/, "/you": /All of this is on this device/, "/privacy": /What stays with you/, "/safety": /When something is wrong/, "/features": /What you can do/, "/about": /The problem[\s\S]*GitHub/, "/doctor": /Print/i, "/setup": /You already have a week/, "/credits": /MakeHuman/, ...((await fetch(`${url}/meals/list`)).ok ? { "/meals/list": /Shopping list/ } : {}) };

const first = await c.newPage(); await first.goto(`${url}/home`);
const many = () => first.evaluate(async () => { let n = 0; for (const k of await caches.keys()) n += (await (await caches.open(k)).keys()).length; return n; });
let before = -1, now = 0; for (let n = 0; n < 40 && (now === 0 || now !== before); n++) { before = now; await first.waitForTimeout(3000); now = await many(); }
console.log(`${now} files kept.`); await first.close(); await c.setOffline(true);

for (const [at, own] of Object.entries(PAGES)) {
  const p = await c.newPage(), broke = []; p.on("pageerror", (e) => broke.push(e.message));
  const opened = await p.goto(url + at).then(() => true, () => false); let words = "";
  for (let n = 0; n < 20 && !own.test(words); n++) { await p.waitForTimeout(400); words = await p.locator("body").innerText().catch(() => ""); }
  check(`${at} opens`, opened && own.test(words) && !broke.length, [...broke, words].join(" | ")); await p.close();
}
const p = await c.newPage(); await p.goto(`${url}/try`); await p.getByRole("button", { name: "None of these" }).click(); let words = "";
for (let n = 0; n < 30 && !/Speaking/.test(words); n++) { await p.waitForTimeout(400); words = await p.locator("[role=dialog]").innerText().catch(() => ""); }
check("a lesson starts and speaks", /Speaking/.test(words), words);
await browser.close(); console.log(missed ? `\n${missed} things did not hold.` : "\nEverything held."); process.exit(missed ? 1 : 0);
