// Every movement the camera can count, tried in the app itself without a person: films of our own drawn body are opened on the page /sight, and the page's own finder looks at them as they play.
// It sets what Taal counted beside what is in the film, looks at what is said, and fails if anything goes to another site or is sent at all.
//   node tests/watch.mjs http://localhost:3310 [movement movement] [--pictures <folder>]
// Drawn films are not proof on people. They are made by tests/films.mjs, and stay on this computer. Films play as fast as they are, so three run at a time.
import { existsSync, readFileSync } from "node:fs";
import { openBrowser } from "./pictures.browser.mjs";
import { FILMS_AT, filmsOf, SEEN_FROM } from "./films.mjs";

const args = process.argv.slice(2), at = args.indexOf("--pictures"), shots = at < 0 ? null : args.splice(at, 2)[1], [url = "http://localhost:3310", ...some] = args, here = new URL(url).host;
const read = (path) => JSON.parse(readFileSync(new URL(`../content/${path}`, import.meta.url), "utf8")), plans = read("sight/plan.json"), words = read("words/new/watch.json");
const cards = await fetch(`${url}/api/cards/en`).then((r) => r.json()), cardOf = (id) => cards.find((c) => c.id === id), nameOf = (id) => cardOf(id).names.en, /** The jumping jack's card also says to keep the arms low, which can't be counted, so the camera has words of its own there. */
  fixOf = (id, mistake) => words[`watch.cue.${mistake}`]?.en ?? cardOf(id).mistakes.find((m) => m.id === mistake).fix;
const twice = (id) => (cardOf(id).sides === "one_then_other" ? 2 : 1), wrong = [], check = (ok, what) => { console.log(`${ok ? "ok   " : "WRONG"} ${what}`); if (!ok) wrong.push(what); };
/** One good film of each, and the one with the mistake that is put right. */
const tries = Object.keys(SEEN_FROM).filter((id) => !some.length || some.includes(id)).flatMap((id) => { const fault = plans[id].fault?.id; return [{ id, film: "good_1" }, ...(fault ? [{ id, film: `fault_${fault}`, says: fixOf(id, fault) }] : [])]; });
const missing = tries.filter((t) => !existsSync(`${FILMS_AT}${t.id}/${t.film}.mp4`)); if (missing.length) { console.error(`Films are missing, make them with tests/films.mjs: ${missing.map((t) => `${t.id}/${t.film}`).join(", ")}`); process.exit(1); }

const b = await openBrowser();
async function one({ id, film, says }) {
  const c = await b.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" }), p = await c.newPage(), away = [], what = `${id}/${film}`;
  c.on("request", (r) => { if (/^(https?|wss?):/.test(r.url()) && (new URL(r.url()).host !== here || r.method() !== "GET")) away.push(`${r.method()} ${r.url()}`); }); p.on("pageerror", (e) => check(false, `${what}: the page broke: ${e.message.slice(0, 160)}`));
  await p.addInitScript(() => { localStorage.setItem("taal.language", "en"); window.lines = []; setInterval(() => { const l = document.querySelector("section [role=status]")?.innerText.replace(/\s+/g, " ").trim(); if (l && l !== window.lines.at(-1)) window.lines.push(l); }, 60); });
  await p.goto(`${url}/sight`); const group = { legs: "Legs", arms: "Arms · Chest · Back", pulse: "Heart" }, tile = p.getByRole("radio", { name: nameOf(id), exact: true });
  await p.getByRole("button", { name: group.legs, exact: true }).waitFor({ timeout: 60_000 }); await p.waitForFunction(() => document.querySelector("fieldset label span")?.textContent, null, { timeout: 60_000 });
  for (const name of Object.values(group)) { if (await tile.count()) break; await p.getByRole("button", { name, exact: true }).click(); await p.waitForTimeout(150); }
  await tile.check({ force: true }); const told = await p.locator("fieldset [role=status]").innerText();
  await p.evaluate(() => { window.lines = []; }); await p.locator("input[type=file]").setInputFiles(`${FILMS_AT}${id}/${film}.mp4`);
  if (shots) { await p.waitForTimeout(12_000); await p.screenshot({ path: `${shots}/${id}-${film}.jpg`, type: "jpeg", quality: 80 }); }
  await p.getByRole("button", { name: "Watch again" }).waitFor({ timeout: 200_000 }); const lines = await p.evaluate(() => window.lines), got = Number(/\d+/.exec(await p.locator("h1").innerText())?.[0]), due = filmsOf(id)[film].reps * twice(id), fixes = cardOf(id).mistakes.map((m) => fixOf(id, m.id)), said = fixes.filter((f) => lines.some((l) => l.includes(f)));
  check(got === due && said.join() === (says ?? ""), `${what.padEnd(40)} counted ${got} of ${due}, and said ${said.length ? `"${said.join(" ")}"` : "nothing to change"}`);
  if (!says) check(told.includes(plans[id].fault ? words["watch.corrects"].en : words["watch.counts"].en), `${what.padEnd(40)} is offered as: ${told.replace(/\s+/g, " ")}`);
  check(!away.length, `${what.padEnd(40)} nothing went to another site and nothing was sent${away.length ? `: ${away.slice(0, 3).join(", ")}` : ""}`); await c.close();
}
const line = [...tries]; await Promise.all([1, 2, 3].map(async () => { for (let t = line.shift(); t; t = line.shift()) await one(t).catch((e) => check(false, `${t.id}/${t.film}: ${e.message.slice(0, 200)}`)); }));
await b.close(); console.log(wrong.length ? `\n${wrong.length} wrong` : "\nall right"); process.exit(wrong.length ? 1 : 0);
