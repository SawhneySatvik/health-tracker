// Two made-up people go through the whole app as somebody new would: Papa in Hindi on a phone size, Meera in English on a laptop size, who only has his link.
//   node tests/person.mjs [http://127.0.0.1:3322] [--pictures=<folder>] [--base=http://127.0.0.1:3393]
// It needs the app with its switches on, tests/base.mjs behind it, and a coach that answers (TAAL_MODE=live), which costs a few credits. Its passwords are made here and never shown.
import { randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { microphone, sound } from "./days.browser.mjs";
import { openBrowser } from "./pictures.browser.mjs";

const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3), url = process.argv.slice(2).find((a) => a.startsWith("http")) ?? "http://127.0.0.1:3322", OUT = arg("pictures");
if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) { console.error("This makes an account and deletes it. It only runs against this Mac."); process.exit(1); }
if (OUT) mkdirSync(OUT, { recursive: true });
const read = (f) => JSON.parse(readFileSync(new URL(`../content/words/${f}.json`, import.meta.url), "utf8")), W = read("hi"), B = read("new/buddy"), T = read("new/together"), N = read("new/nudges"), F = read("new/flows"), S = read("new/setup"), M = read("new/meals");
const list = [], began = Date.now(), is = (n, what, ok, saw = "") => { list.push({ n, what, ok: Boolean(ok) }); console.log(`${ok ? "right" : "WRONG"}  ${n}  ${what}${ok ? "" : `\n         saw: ${String(saw).replace(/\s+/g, " ").slice(0, 500)}`}`); return Boolean(ok); };
const browser = await openBrowser(), open = [];

/** One person with a browser of their own, and every answer our server gave them. */
async function person(name, { language, size, phone, light = "light" }) {
  const c = await browser.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 2, hasTouch: phone, isMobile: phone, permissions: ["microphone"], locale: "en-IN", timezoneId: "Asia/Kolkata", colorScheme: light, reducedMotion: "reduce" }); open.push(c);
  await c.addInitScript(microphone); await c.addInitScript((l) => { if (!localStorage.getItem("taal.language")) localStorage.setItem("taal.language", l); }, language);
  const p = await c.newPage(), broke = [], got = []; p.setDefaultTimeout(20_000); p.on("pageerror", (e) => broke.push(e.message.slice(0, 200)));
  p.on("response", async (r) => { if (/\/api\//.test(r.url())) got.push({ at: new URL(r.url()).pathname, status: r.status(), asked: r.request().postData() ?? "", said: await r.text().catch(() => "") }); });
  const main = p.locator("main"), button = (w, where = p) => where.getByRole("button", { name: w, exact: typeof w === "string" }).filter({ visible: true }).first();
  return { c, p, main, broke, got, button, tap: (w, where) => button(w, where).click(), go: (at) => p.goto(url + at), wait: (ms) => p.waitForTimeout(ms), words: () => main.innerText(),
    sees: (w, ms = 15_000, where = p) => where.getByText(w).filter({ visible: true }).first().waitFor({ timeout: ms }).then(() => true, () => false),
    say: (w) => p.evaluate((b) => window.speakUp(b), sound(w, language)), async shot(what) { if (OUT) await p.screenshot({ path: `${OUT}/${name}-${what}.jpg`, type: "jpeg", quality: 82 }); } };
}
const part = async (n, does) => { const at = Date.now(); try { await does(); } catch (e) { is(n, "ran to its end", false, e.message ?? e); await papa.shot(`${n}-stuck`).catch(() => {}); await meera?.shot(`${n}-stuck`).catch(() => {}); } console.log(`       ${n}: ${((Date.now() - at) / 1000).toFixed(0)} s`); };

const papa = await person("papa", { language: "hi", size: [390, 844], phone: true }); let meera = null, link = "";
const email = `papa-${randomUUID().slice(0, 8)}@example.com`, password = randomBytes(9).toString("base64url");
const signIn = async (who, fresh) => {
  const { p } = who; await who.go("/account"); await p.locator("input[type=email]").waitFor(); await who.wait(600); const have = who.button(W["account.have"]);
  if (fresh !== (await have.isVisible())) await (fresh ? who.button(W["account.new"]) : have).click();
  await p.locator("input[type=email]").fill(email); await p.locator("input[type=password]").fill(password); await p.locator("form [type=submit]").click();
};
const agree = async (who) => { const { p } = who; await p.locator("main input[type=checkbox]").waitFor({ state: "attached" }); await p.locator("main label").filter({ has: p.locator("input[type=checkbox]") }).click(); await who.tap(W["account.go"]); const mine = who.button(W["account.join.yes"]); if (await mine.waitFor({ timeout: 2500 }).then(() => true, () => false)) await mine.click(); };
/** Types one sentence to the coach on the first page of the day, and says yes to what was understood. */
const tell = async (who, words) => {
  const box = who.p.locator("[role=dialog]"); await who.go("/home"); await who.wait(2500); await who.tap(W["home.mic"]); await who.wait(1200); const line = box.getByRole("textbox"); await line.fill(words); await who.p.keyboard.press("Enter");
  const sure = box.getByRole("button", { name: W["talk.sure"] }); const asked = await sure.waitFor({ timeout: 20_000 }).then(() => true, () => false), seen = await box.innerText(); if (asked) await sure.click(); await who.wait(1500); await box.getByRole("button", { name: W["coach.done"], exact: true }).click().catch(() => {}); await who.wait(800); return { asked, seen };
};
const kept = (who, table) => who.p.evaluate((t) => new Promise((ok, no) => { const r = indexedDB.open("taal"); r.onerror = () => no(r.error); r.onsuccess = () => { const q = r.result.transaction(t).objectStore(t).getAll(); q.onsuccess = () => { r.result.close(); ok(q.result); }; }; }), table);

await part("1", async () => {
  await signIn(papa, true); await agree(papa); is("1", "makes an account and says yes to keeping the days", await papa.sees(W["account.on"], 15_000), await papa.words()); await papa.shot("1-account");
  await papa.tap(W["account.out.do"]); await papa.wait(500); await papa.tap(W["account.out.do"]).catch(() => {}); is("1", "signs out", await papa.sees(W["account.out"], 15_000), await papa.words());
  await signIn(papa, false); is("1", "signs in again", await papa.sees(W["account.on"], 15_000), await papa.words());
});
await part("2", async () => {
  const { p, tap } = papa, rest = async () => { for (let n = 0; n < 8 && (await papa.button(S["ask.rest"].hi).isVisible()); n++) { await tap(S["ask.rest"].hi); await papa.wait(700); } };
  const at = () => p.evaluate(() => document.querySelector("[data-flow]")?.getAttribute("data-step")), next = async (from) => { await papa.wait(900); if ((await at()) === from) await tap(W["setup.next"]); await p.waitForFunction((s) => document.querySelector("[data-flow]")?.getAttribute("data-step") !== s, from); await papa.wait(700); };
  await papa.go("/setup"); await papa.wait(2500);
  await tap(W["setup.goal.move"]); await next("goal"); await tap("4"); await tap("20"); await next("time"); await tap(W["setup.place.home"]); await next("place"); await tap(W["setup.food.veg"]); await next("food");
  await rest(); const knee = p.getByRole("button", { name: /घुटन/ }).or(p.getByRole("checkbox", { name: /घुटन/ })).filter({ visible: true }).first(); await knee.click(); await papa.wait(500); await papa.shot("2-knee"); await rest(); await tap(W["setup.health.some"]); await papa.wait(1500);
  for (let n = 0; n < 4 && (await at()) !== "active"; n++) { if ((await at()) === "more") await papa.shot("2-more"); await tap(W["setup.next"]); await papa.wait(1200); }
  await tap(W["setup.active.no"]); await next("active"); await p.locator("main form input").first().fill("Telma 40"); await p.locator("main input[type=time]").first().fill("08:00"); await tap(W["setup.medicines.add"]); await papa.wait(600); await papa.shot("2-tablet"); await tap(W["setup.next"]); await papa.wait(1200);
  await p.getByRole("textbox").first().fill("Papa"); await p.getByRole("textbox").nth(1).fill("1965"); await tap(W["setup.next"]); await papa.wait(1200); await tap(W["setup.next"]); await papa.wait(1500); await papa.shot("2-week"); const week = await papa.words(); await tap(W["setup.week.start"]); await p.waitForURL("**/home");
  const me = (await kept(papa, "kept")).find((x) => x.key === "profile")?.value; is("2", "the setup is kept: name, a sore knee, one tablet at 8", me?.name === "Papa" && me.concerns.some((x) => x.what === "knee") && me.medicines.length === 1 && me.medicines[0].times.join() === "08:00", JSON.stringify({ name: me?.name, concerns: me?.concerns, medicines: me?.medicines })); is("2", "the first week heeds the knee", /घुटन/.test(week), week);
});
await part("3", async () => {
  await papa.go("/home"); await papa.wait(2500); const before = await kept(papa, "plan"), { asked, seen } = await tell(papa, "दो रोटी और दाल खाई, पाँच घंटे सोया, और गोली ले ली।"); is("3", "the coach asks if it understood", asked, seen); await papa.wait(1500);
  const lines = (await kept(papa, "lines")).filter((l) => !l.gone), of = (k) => lines.filter((l) => l.kind === k); is("3", "two rotis and dal, five hours and the tablet are written down", of("food").length + of("meal").length >= 1 && of("sleep")[0]?.data.hours === 5 && (of("dose").length || of("medicine").length || of("taken").length), JSON.stringify(lines.map((l) => [l.kind, l.data])));
  await papa.p.evaluate(() => scrollTo(0, 0)); const why = papa.p.getByText("ऐसा क्यों?").filter({ visible: true }).first(), there = await why.waitFor({ timeout: 10_000 }).then(() => true, () => false); if (there) { await why.click(); await papa.wait(1200); } const now = await papa.words(); await papa.shot("3-lighter"); is("3", "today is lighter and says why", there && /5 घंटे|पाँच घंटे|नींद/.test(now) && /हल्क/.test(now), now); void before;
});
await part("4", async () => {
  const { p } = papa; await papa.go("/move/now?do=sit_to_stand"); await papa.wait(2500); await papa.tap(W["move.start"]); const yes = papa.button(F["flows.listen.yes"].hi); if (await yes.waitFor({ timeout: 6000 }).then(() => true, () => false)) await yes.click(); await papa.wait(7000); await papa.shot("4-moving");
  const from = papa.got.length; await papa.say("रुको। मेरे घुटने कहाँ जाने चाहिए?"); const spoke = await p.waitForFunction((w) => document.querySelector("[role=dialog]")?.innerText.includes(w), "घुटन", { timeout: 25_000 }).then(() => true, () => false); await papa.wait(2500); await papa.shot("4-answer");
  const said = await p.locator("[role=dialog]").first().innerText().catch(() => ""), turns = papa.got.slice(from).filter((g) => /turn|lesson|line/.test(g.at)); is("4", "asked aloud in the middle of the movement, the coach answers about the knees", spoke && turns.some((t) => t.status === 200), `${said} | ${turns.map((t) => `${t.at} ${t.status} ${t.said.slice(0, 200)}`).join(" ; ")}`); console.log(`         it said: ${said.replace(/\s+/g, " ").slice(0, 300)}`);
});
await part("5", async () => {
  const { p } = papa; await papa.go("/meals"); await papa.tap(W["meals.make"]); await papa.wait(1500); await papa.tap(W["day.meal.dinner"]); await papa.wait(2500); const rows = papa.main.locator("ul li > button"), before = await rows.allInnerTexts(); await rows.last().click(); await papa.wait(900); await papa.tap(W["week.swap"]); await papa.wait(2000); const after = await rows.allInnerTexts(); is("5", "one dish is changed, the others stay", before.length === after.length && before.filter((b, n) => b !== after[n]).length === 1, `${before.join(", ")} -> ${after.join(", ")}`); await papa.shot("5-dish");
  await p.getByRole("link", { name: M["list.title"].hi }).first().click(); await p.waitForURL("**/meals/list"); await p.getByRole("checkbox").first().waitFor(); const n = await p.getByRole("checkbox").count(); is("5", "the shopping list opens, with things to tick", n > 3, n); await papa.shot("5-list");
});
await part("6", async () => {
  const { asked, seen } = await tell(papa, "आज सुबह मेरा बीपी 138 और 86 था।"); const all = (await kept(papa, "lines")).filter((l) => !l.gone), bp = all.filter((l) => /138/.test(JSON.stringify(l.data)) && !all.some((o) => o.replaces === l.id)); /* the yes replaces the first guess */ is("6", "the reading is written down once, as it was said", bp.length === 1 && /86/.test(JSON.stringify(bp[0].data)), `${asked} ${seen} ${JSON.stringify(bp)}`);
  await papa.go("/doctor"); await papa.wait(3000); const page = await papa.p.locator("article").innerText(); is("6", "the page for the doctor shows it once, with the tablet and the knee", (page.match(/138\/86/g) ?? []).length === 1 && /Telma/.test(page) && /घुटन|knee/i.test(page), page); await papa.shot("6-doctor");
});
await part("7", async () => {
  const { p, main } = papa; await papa.go("/buddy"); const boxes = main.locator("form input:not([type=checkbox])"); await boxes.first().waitFor(); await papa.wait(1200); await boxes.nth(0).fill("Papa"); await boxes.nth(1).fill("Meera"); await main.getByRole("button", { name: B["buddy.make"].hi }).click(); const wa = p.getByRole("link", { name: B["buddy.whatsapp"].hi }); await wa.waitFor(); link = /http\S+\/with#\S+/.exec(decodeURIComponent(await wa.getAttribute("href")))[0];
  meera = await person("meera", { language: "en", size: [1440, 900], phone: false, light: "dark" }); await meera.p.goto(link); await meera.main.locator("input").first().waitFor(); await meera.wait(800); await meera.shot("7-asked"); await meera.main.locator("input").first().fill("Meera"); await meera.tap(B["with.yes"].en); is("7", "Meera says yes without an account", await meera.sees("Nudge Papa"), await meera.words()); is("7", "and Papa sees that", (await papa.go("/buddy"), await papa.sees(/Meera/)), await papa.words());
});
const box = (id) => papa.p.locator(`#close-${id}`), flip = (id) => papa.p.locator(`label:has(#close-${id})`).click(), again = async () => { await meera.p.evaluate(() => dispatchEvent(new Event("focus"))); await meera.wait(1500); };
/** What a buddy may never get while the tick is off: a word about the night, or its number. */
const night = (t) => /sleep|slept|"hours"|नींद|\b5(\.0)? hours/i.test(t);
await part("8", async () => {
  const before = meera.got.length; await papa.go("/buddy"); await papa.tap(B["buddy.change"].hi); await papa.wait(900);
  for (const c of ["meals", "meds"]) { await flip(c); const ask = papa.p.getByRole("group").filter({ hasText: "ठीक है?" }); await ask.getByRole("button", { name: B["close.yes"].hi, exact: true }).and(papa.p.locator(":not([aria-disabled=true])")).click(); await papa.p.waitForFunction((id) => document.getElementById(id)?.checked, `close-${c}`); await papa.p.waitForFunction(() => document.querySelector("[id^=close-]")?.getAttribute("aria-disabled") !== "true"); }
  is("8", "meals and medicines are ticked, sleep and workout are not", (await box("meals").isChecked()) && (await box("meds").isChecked()) && !(await box("sleep").isChecked()) && !(await box("workout").isChecked())); await box("sleep").scrollIntoViewIfNeeded(); await papa.shot("8-ticks");
  await again(); const day = await meera.p.locator("[class*=seen] ul[class*=day]").innerText().catch(() => ""), sent = meera.got.slice(before).filter((g) => g.at.startsWith("/api/buddy")), page = await meera.words(), never = await meera.p.locator("p[class*=never]").allInnerTexts();
  is("8", "Meera sees his meals and his medicines", /roti/i.test(day) && /medicine/i.test(day), day); console.log(`         she sees: ${day.replace(/\s+/g, " ")}`); is("8", "her page says nothing about his sleep, but that she never sees it", !night(never.reduce((t, n) => t.replace(n, ""), page)) && /sleep/.test(never.join(" ")), page); is("8", "and the server sent her nothing about sleep", sent.length > 0 && sent.every((g) => !night(g.said)), sent.map((g) => g.said).join(" | ")); await meera.shot("8-her-page");
});
await part("9", async () => {
  is("9", "she isn't offered a \"well done\" before he has moved", (await meera.p.getByText(N["nudge.proud"].en).count()) === 0); await meera.p.getByText(N["nudge.go"].en).first().click(); await meera.wait(1500); await papa.p.evaluate(() => dispatchEvent(new Event("focus"))); is("9", "her nudge reaches him", await papa.sees(N["nudge.go"].hi), await papa.words()); await papa.shot("9-nudge");
  await papa.p.getByRole("link", { name: T["together.go"].hi }).click(); await papa.sees(T["together.title"].hi); await meera.p.getByRole("link", { name: T["together.go"].en }).click(); await meera.sees(T["together.title"].en); await meera.wait(1500);
  for (const [who, l] of [[meera, "en"], [papa, "hi"]]) { await who.tap(T["together.ready"][l]); const none = who.button(l === "en" ? "None of these" : W["try.no"]); if (await none.waitFor({ timeout: 2500 }).then(() => true, () => false)) await none.click(); }
  const both = await Promise.all([papa, meera].map((x) => x.p.waitForFunction(() => document.querySelector("main")?.dataset.screen === "go", null, { timeout: 20_000 }).then(() => Date.now(), () => null))); is("9", "both start to move together", both[0] && both[1], `${await papa.words()} | ${await meera.words()}`); if (both[0] && both[1]) console.log(`         ${Math.abs(both[0] - both[1])} ms apart, on one Mac`); await papa.wait(2500); await papa.shot("9-together"); await meera.shot("9-together");
  await papa.go("/buddy"); await papa.tap(B["buddy.change"].hi); await papa.wait(900); await flip("meals"); await papa.p.waitForFunction(() => !document.getElementById("close-meals")?.checked); await papa.wait(1000); await meera.p.goto(`${url}/with`); await meera.sees("Nudge Papa"); await meera.wait(1200); const day = await meera.p.locator("[class*=seen] ul[class*=day]").innerText().catch(() => ""); is("9", "one tick taken back, and his meals are gone from her page", !/roti|food/i.test(day) && /medicine/i.test(day), day);
});
await part("10", async () => {
  const { p } = papa; await papa.go("/home"); await papa.wait(2000); await p.locator('header button[aria-haspopup="dialog"]').first().click(); const sheet = p.locator("dialog[open]"); is("10", "the help is one tap away, with 112", await sheet.locator('a[href="tel:112"]').waitFor({ timeout: 5000 }).then(() => true, () => false)); await papa.shot("10-help"); await p.keyboard.press("Escape"); await papa.wait(500);
  await papa.tap(W["home.mic"]); await papa.wait(1200); await p.locator("[role=dialog]").getByRole("textbox").fill("सीने में दर्द हो रहा है"); await p.keyboard.press("Enter"); is("10", "a danger sentence stops everything and shows 112", await p.locator('a[href="tel:112"]').filter({ visible: true }).first().waitFor({ timeout: 8000 }).then(() => true, () => false), await p.locator("body").innerText()); await papa.shot("10-danger");
});
const count = async (who) => (await kept(who, "lines")).filter((l) => !l.gone).length; let there = 0, second = null;
await part("11", async () => {
  await papa.go("/home"); await papa.wait(2500); there = await count(papa); await papa.p.reload(); await papa.wait(2500); is("11", "after a reload the days are still there", there > 3 && (await count(papa)) === there, there); await papa.go("/account"); is("11", "everything has reached the account", await papa.sees(W["account.sent"], 20_000), await papa.words());
  second = await person("papa-second", { language: "hi", size: [1280, 800], phone: false }); await signIn(second, false); await second.sees(W["account.on"], 20_000); await second.go("/home"); await second.wait(3500); const n = await count(second), me = (await kept(second, "kept")).find((x) => x.key === "profile")?.value; is("11", "signed in on a second browser, the same days and setup are there", n === there && me?.name === "Papa" && me.medicines.length === 1, `${n} of ${there}, ${me?.name}`); await second.shot("11-second");
});
await part("12", async () => {
  await papa.go("/account"); await papa.tap(W["you.delete"]); await papa.wait(700); await papa.shot("12-asks"); await papa.tap(W["you.delete.yes"]); await papa.p.waitForURL(`${url}/`, { timeout: 15_000 }); await papa.go("/account"); is("12", "the account is deleted, and nobody is signed in", await papa.sees(W["account.out"], 15_000), await papa.words()); await papa.shot("12-gone"); is("12", "this device holds none of his days any more", (await count(papa)) === 0);
  await meera.p.goto(`${url}/with`); await meera.wait(2500); const her = await meera.words(); is("12", "Meera's page shows nothing of him any more", !/Nudge Papa|Medicines/.test(her), her); await meera.shot("12-her-page");
  const c = await person("papa-third", { language: "hi", size: [390, 844], phone: true }); await signIn(c, false); is("12", "signing in with it no longer works", await c.sees(W["account.wrong"], 10_000), await c.words()); await c.go("/home"); is("12", "and a new browser has none of his days", (await count(c).catch(() => 0)) === 0); await c.shot("12-sign-in");
});
const broke = [papa, meera, second].filter(Boolean).flatMap((x) => x.broke), server = [papa, meera, second].filter(Boolean).flatMap((x) => x.got).filter((g) => g.status >= 500); is("all", "no page broke on the way", !broke.length, broke.join(" | ")); is("all", "no answer of the server was an error of its own", !server.length, server.map((g) => `${g.at} ${g.status} ${g.said.slice(0, 120)}`).join(" | "));
for (const c of open) await c.close().catch(() => {}); await browser.close(); const wrong = list.filter((x) => !x.ok); console.log(`\n${list.length - wrong.length} right, ${wrong.length} wrong, in ${Math.round((Date.now() - began) / 1000)} seconds`); process.exit(wrong.length ? 1 : 0);
