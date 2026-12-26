// Six sample papers through a real browser, the way a person would: setup, the medicines page, a photo. Checks what is offered, that nothing is kept without a yes, and that no dose is ever filled in.
//
//   node tests/papers.mjs [http://127.0.0.1:3321] [typed handwritten hindi diet blurred ticket]     needs a running app. With a real key each paper costs half a credit; the blurred one is never sent
//   node tests/papers.mjs --again ...     the answers of the last run once more, in four sizes, day and night, English and Hindi. Costs nothing
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { person } from "./days.browser.mjs";
import { openBrowser, settle, windowFor } from "./pictures.browser.mjs";

const PAPERS = {
  typed: { is: "read", offers: ["Telma", "Glycomet GP", "Zentorva"], unknown: ["Zentorva"], unsure: 0, stop: 1 },
  handwritten: { is: "read", offers: ["Thyronorm", "Livogen", "Corvadil"], unknown: ["Corvadil"], unsure: 1, stop: 0 },
  hindi: { is: "read", offers: ["टेल्मा", "मेटफॉर्मिन", "कफ़ोरिन"], unknown: ["कफ़ोरिन"], unsure: 0, stop: 0 },
  diet: { is: "read", offers: [], unknown: [], unsure: 0, stop: 0, meals: { breakfast: "08:30", lunch: "13:15", dinner: "20:00" } },
  blurred: { is: "blurred" }, ticket: { is: "other" },
};
const args = process.argv.slice(2), again = args.includes("--again"), url = args.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:3321", names = args.filter((a) => a in PAPERS || (again && ["ask", "reading"].includes(a))), all = names.length ? names : Object.keys(PAPERS);
const here = new URL("./", import.meta.url).pathname, out = `${here}pictures/papers/`; mkdirSync(out, { recursive: true });
const file = (name) => `${here}papers/${name}.jpg`, browser = await openBrowser(); let missed = 0;
const shown = (page) => page.locator("dialog").getAttribute("data-step"), done = async (page) => { for (let n = 0; n < 200; n++) { if (!["ask", "reading"].includes(await shown(page))) return shown(page); await page.waitForTimeout(250); } return "never"; };

/** Setup, up to the page about medicines. */
async function toMedicines(m) {
  const exact = (label) => m.page.locator("main").getByRole("button", { name: label, exact: true }).first().click();
  await m.open("/setup"); for (const label of ["To get stronger", "Next", "4", "20", "Next", "At home", "Next", "Vegetarian", "Next", "None of these", "Yes, mostly", "Next"]) await exact(label);
  await m.page.getByRole("button", { name: "Photo of a prescription or diet chart" }).click();
}

async function through(name, phone) {
  const want = PAPERS[name], m = await person(browser, { url, name, phone, out }), { page } = m, kept = async () => (await m.kept("kept")).find((k) => k.key === "profile")?.value; let last = null, sent = 0; console.log(`\n${name}${phone ? ", on a phone" : ""}`);
  page.on("request", (r) => { if (new URL(r.url()).pathname === "/api/paper") sent++; }); page.on("response", async (r) => { if (r.url().endsWith("/api/paper/read")) last = await r.json().catch(() => last); });
  try {
    await toMedicines(m); const box = page.locator("dialog"), note = box.getByText("may keep it for some weeks"); await note.waitFor();
    const [says, chooses] = [await note.boundingBox(), await box.getByText("Choose a photo").boundingBox()]; m.check("who reads the photo, and for how long they may keep it, stands above the button", says.y + says.height <= chooses.y);
    const before = JSON.stringify(await kept()); await box.locator("input[type=file]").last().setInputFiles(file(name)); const began = Date.now(), is = await done(page); await m.wait(700); await m.shot("read");
    m.check(`comes back as "${want.is}" (${((Date.now() - began - 700) / 1000).toFixed(1)} s)`, is === want.is, is); m.check("nothing is kept yet", JSON.stringify(await kept()) === before);
    if (name === "blurred") m.check("it was not sent anywhere", sent === 0); else { m.check("it was sent once", sent === 1); writeFileSync(`${out}${name}.json`, JSON.stringify(last, null, 1)); }
    if (last?.sample) console.log("       this was the stand-in, not Sarvam"); else if (last) console.log(`       Sarvam's answer, as drafts: ${JSON.stringify(last)}`);
    if (is === "read" && !last.sample) {
      m.check(`offers ${want.offers.join(", ") || "no medicine"}`, last.medicines.map((x) => x.name).join() === want.offers.join(), last.medicines.map((x) => x.name).join()); m.check(`doesn't know ${want.unknown.join(", ") || "any of none"}`, last.medicines.filter((x) => !x.row).map((x) => x.name).join() === want.unknown.join());
      m.check(`${want.unsure} lines unread, ${want.stop} to stop`, last.unsure.length === want.unsure && last.stop.length === want.stop, JSON.stringify([last.unsure, last.stop])); m.check("the meal times", JSON.stringify(last.meals) === JSON.stringify(want.meals ?? null), JSON.stringify(last.meals));
    }
    if (last?.medicines?.length) {
      const first = last.medicines[0].name; m.check("no field for a dose before a yes", (await box.locator("input:not([type=file])").count()) === 0); await box.getByRole("button", { name: `Yes, I take it: ${first}` }).click(); await box.getByText(`${first} is on your list.`).waitFor(); await m.wait(400);
      const mine = (await kept()).medicines; m.check("one yes keeps one medicine, with no dose and no time", mine.length === 1 && mine[0].name === first && mine[0].strength === null && !mine[0].times.length, JSON.stringify(mine)); m.check("the field for the dose is empty", (await box.getByLabel("How much, as on the strip").inputValue()) === ""); await m.shot("yes");
      await box.getByRole("button", { name: `Take it back: ${first}` }).click(); await box.getByRole("button", { name: `Yes, I take it: ${first}` }).waitFor(); await m.wait(400); m.check("taking it back leaves nothing", !(await kept()).medicines.length && (await kept()).setup.screen[6] === null);
    }
    if (last?.meals) { await box.getByRole("button", { name: "Yes, use these" }).click(); await box.getByText("I plan around these times now").waitFor(); await m.wait(400); m.check("the meal times are kept after a yes", JSON.stringify((await kept()).setup.meal_times) === JSON.stringify(last.meals)); }
    await page.keyboard.press("Escape"); await m.wait(400); m.check("Escape closes it, back on setup", (await box.count()) === 0 && (await page.locator("main h1").innerText()).includes("medicines"));
  } catch (e) { m.check("got to the end", false, e.message); await m.shot("stopped").catch(() => {}); }
  m.check("no script failed", !m.broke.length, m.broke.join(" | ")); missed += m.results.filter((r) => !r.held).length; await m.close();
}

/** The same answers, drawn in every size, light and language, from the page about you. */
async function draw(state, name, [width, height], light, language) {
  const phone = width < 760, c = await windowFor(browser, url, { storageState: state, viewport: { width, height }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone, colorScheme: light === "day" ? "light" : "dark", reducedMotion: "reduce", serviceWorkers: "block" }), id = `${name}-${width}-${light}-${language}`;
  await c.addInitScript((l) => { localStorage.setItem("taal-language", l); localStorage.setItem("taal.language", l); }, language);
  await c.route("**/api/paper", (r) => r.fulfill({ json: { paper: "x".repeat(40) } })); await c.route("**/api/paper/read", (r) => (name === "reading" ? r.fulfill({ json: { is: "reading" } }) : r.fulfill({ body: readFileSync(`${out}${name}.json`), contentType: "application/json" })));
  const p = await c.newPage(); p.on("pageerror", (e) => { missed++; console.log(`${id}: a script failed: ${e.message}`); });
  await p.goto(`${url}/you#medicines`); await p.locator("[aria-haspopup=dialog]").click(); await p.waitForTimeout(1200);
  if (name !== "ask") { await p.locator("dialog input[type=file]").last().setInputFiles(file(name === "reading" ? "typed" : name)); if (name === "reading") await p.waitForTimeout(1500); else await done(p); await p.waitForTimeout(600); }
  await p.screenshot({ path: `${out}${id}.jpg`, type: "jpeg", quality: 82 });
  const wide = await p.evaluate(() => { const d = document.querySelector("dialog"); return d.scrollWidth > d.clientWidth + 1; }); if (wide) { missed++; console.log(`${id}: runs off the side`); }
  const yes = p.locator("dialog li button").first(); if (name === "typed" && (await yes.count())) { await yes.click(); await p.waitForTimeout(500); await p.screenshot({ path: `${out}${id}-yes.jpg`, type: "jpeg", quality: 82 }); }
  if (phone || name === "typed" || name === "diet") { await p.evaluate(() => { const d = document.querySelector("dialog"); d.scrollTo(0, d.scrollHeight); }); await p.waitForTimeout(300); await p.screenshot({ path: `${out}${id}-end.jpg`, type: "jpeg", quality: 82 }); }
  await c.close();
}

if (again) { const state = await settle(browser, url); for (const name of names.length ? names : ["ask", "reading", ...all]) for (const size of [[390, 844], [1440, 900]]) for (const light of ["night", "day"]) for (const language of ["en", "hi"]) await draw(state, name, size, light, language); console.log(`Pictures in ${out}`); }
else for (const [i, name] of all.entries()) await through(name, i % 2 === 1);
await browser.close(); console.log(missed ? `\n${missed} things did not hold.` : "\nEverything held."); process.exit(missed ? 1 : 0);
