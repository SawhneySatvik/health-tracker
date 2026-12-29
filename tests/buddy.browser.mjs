// The buddy as two people see it: Meena, who has an account and a store of her own, and Ravi, who has an old phone and only the link.
//   node tests/buddy.browser.mjs [http://127.0.0.1:3310]      against the real routes, with tests/base.mjs behind them. Its first lines say how to start it
//   node tests/buddy.browser.mjs --fake                       the same walk with a pretend server inside this file. Its answers go through src/buddy/shapes.ts
//   node tests/buddy.browser.mjs --pictures=<folder> [--only=word,word] [--language=en,ta] [--size=390x844,1440x810]     every state, from the pretend server
// It makes one account with an address nobody has, on this Mac only, and refuses any other address.
import { createECDH, randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { openBrowser, settle, startTapping, windowFor } from "./pictures.browser.mjs";
import { checks } from "./pictures.checks.mjs";

// The four of today are behind a switch of their own. --no-close: for an app where it is off.
const CLOSE = !process.argv.includes("--no-close"); for (const s of ["BUDDY", "CLOSE"]) process.env[`NEXT_PUBLIC_TAAL_${s}`] = CLOSE ? "on" : "";
const shape = await import("../src/buddy/shapes.ts"), { CLOSE: FOUR, MORE_LINES } = await import("../src/buddy/lists.ts"), { named } = await import("../src/buddy/closer.ts");
const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3), url = process.argv.slice(2).find((a) => a.startsWith("http")) ?? "http://127.0.0.1:3310", FAKE = process.argv.includes("--fake"), OUT = arg("pictures");
if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) { console.error("This makes an account and nudges. It only runs against this Mac."); process.exit(1); }
const OUT_NOW = arg("now-picture"), of = (file, key) => JSON.parse(readFileSync(new URL(`../content/words/${file}.json`, import.meta.url), "utf8"))[key], END = of("new/flows", "flows.end").en, SIGN = JSON.parse(readFileSync(new URL("../content/safety/lines.json", import.meta.url), "utf8")).lines.en.l_emergency;
const bad = [], is = (what, ok, more = "") => { console.log(ok ? "ok       " : "NOT RIGHT", what, ok ? "" : String(more).slice(0, 400)); if (!ok) bad.push(what); return ok; };
const dayIn = (n = 0) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(Date.now() - 4 * 3_600_000 + n * 86_400_000);

// ---- the pretend server: one invitation, and what both sides are told about it

const uuid = () => randomUUID(), until = () => new Date(Date.now() + 7 * 86_400_000).toISOString();
const plain = (id) => id.replaceAll("_", " "), NAMES = { move: (id) => plain(id)[0].toUpperCase() + plain(id).slice(1), act: (id) => id[0].toUpperCase() + id.slice(1), dish: (id) => (id === "other" ? null : plain(id)), other: "something else" };
/** What one side shows, field by field, as the database does it. */
const shownOf = (s) => ({ name: s.name, day: dayIn(), today: s.days.find((d) => d.day === dayIn())?.what ?? "not_yet", ...(s.shows.includes("week") && { week: s.days.filter((d) => d.day <= dayIn()) }), ...(s.shows.includes("plan") && { plan: s.plan }), ...(s.shows.includes("last") && { last: s.last }), ...(s.shows.includes("cheers") && { cheers: s.came.length }), ...named(Object.fromEntries(FOUR.filter((c) => s.shows.includes(c)).map((c) => [c, s.closer?.[c] ?? null])), NAMES), quiet: s.quiet_ok && s.quiet });
export function pretend(start = {}) {
  const side = (name) => ({ name, shares: false, shows: [], quiet_ok: false, days: [], plan: [], last: null, came: [], left: 3, quiet: false });
  const f = { signed: true, agreed: true, ended: false, state: null, token: null, until: until(), /** answered links and replaced keys */ spent: [], language: "en", app: false, me: side("Meena"), other: side(null), why: null, push: { key: "BKJD6G6tMLDjTXe_jDK_PZScN266HaNyCF9ueN6cqCDDtkcWQltuvNmKvSmpwmUpJZr9BYc_6GL3oMSIJY64rgE", on_time: true }, kinds: [], ...start };
  const may = (from, to) => (f.state !== "on" ? [] : [...(to.shares && from.shares ? shape.NUDGES : to.shares ? shape.TO_WHO_SHOWS : shape.TO_WHO_SEES).filter((n) => !MORE_LINES.includes(n)), ...MORE_LINES]);
  const standing = () => (!f.signed ? { in: false } : f.single ? { in: true, agreed: true, ended: false, pair: null } : { in: true, agreed: f.agreed, ended: f.ended, pair: !f.state ? null : {
    side: "person", state: f.state, me: f.me.name, other: f.other.name, until: f.until, mine: { shares: f.me.shares, shows: f.me.shows, quiet_ok: f.me.quiet_ok }, app: f.app, seen_as: f.me.shares ? shownOf(f.me) : null, them: f.state === "on" && f.other.shares ? shownOf(f.other) : null, nudges: f.me.came, left: f.me.left, can: may(f.me, f.other) } });
  const theirs = () => (f.state === "asked" ? { state: "asked", from: f.me.name, you: f.other.name, shows: f.me.shows, quiet_ok: f.me.quiet_ok, language: f.language, until: until() } : { state: "on", you: f.other.name, until: until(), them: shownOf(f.me), nudges: f.other.came, left: f.other.left, can: may(f.other, f.me) });
  const no = (why, status = 409) => ({ status, body: { error: why, why } }), send = (from, to, what) => { if (!from.left) return false; from.left--; to.came = [{ id: uuid(), what, day: dayIn(), seen: false }, ...to.came]; return true; }, over = () => Object.assign(f, { state: null, token: null, spent: [], me: side(f.me.name), other: side(null) });
  f.buddy = (raw) => {
    if (f.why) return no(f.why, 503); if (!raw) return { body: shape.Standing.parse(standing()) };
    const a = shape.BuddyAsk.parse(raw), said = () => ({ body: shape.Standing.parse(standing()) });
    if (a.do === "invite" || a.do === "again") { if (a.do === "invite") { Object.assign(f.me, { name: a.me, shares: true, shows: a.shows, quiet_ok: a.quiet_ok }); f.other.name = a.other ?? null; f.language = a.language; } if (f.state === "on") f.spent.push(f.token); f.me.shows = f.me.shows.filter((s) => !FOUR.includes(s)); f.me.closer = {}; f.state = "asked"; f.until = until(); f.token = randomBytes(32).toString("base64url"); return { body: shape.Invited.parse({ token: f.token, standing: standing() }) }; }
    if (a.do === "change") {
      if (a.tick?.on && FOUR.includes(a.tick.show) && (f.state !== "on" || a.yes !== f.until)) return no("none", 404); const was = f.me.shows; Object.assign(f.me, Object.fromEntries(Object.entries(a).filter(([k]) => !["do", "tick", "yes"].includes(k))));
      f.me.shows = a.tick ? shape.SHOWS.filter((s) => (s === a.tick.show ? a.tick.on : was.includes(s))) : f.me.shows.filter((s) => !FOUR.includes(s) || was.includes(s)); f.me.closer = Object.fromEntries(Object.entries(f.me.closer ?? {}).filter(([k]) => f.me.shows.includes(k))); } if (a.do === "show") { f.me.days = a.days; if (a.closer) f.me.closer = Object.fromEntries(Object.entries(a.closer).filter(([k]) => f.me.shows.includes(k))); f.me.plan = a.plan ?? f.me.plan; f.me.last = a.last ? { id: a.last, name: a.last } : f.me.last; return { body: { kept: true } }; }
    if (a.do === "nudge" && !send(f.me, f.other, a.what)) return no("enough", 429); if (a.do === "seen") f.me.came = f.me.came.map((n) => ({ ...n, seen: n.seen || a.ids.includes(n.id) })); if (a.do === "stop") over(); return said();
  };
  f.with = (raw) => {
    if (f.why) return no(f.why, f.why === "often" ? 429 : 503); const a = shape.WithAsk.parse(raw); if (f.spent.includes(a.token) && !(a.do === "yes" && a.key === f.token)) return no("answered", 410); if (!f.token || (a.token !== f.token && a.key !== f.token)) return no("nothing", 404);
    if (a.do === "yes" && f.state === "asked") { f.state = "on"; f.until = until(); f.other.name = a.name || f.other.name; f.spent.push(f.token); f.token = a.key; } if (a.do === "nudge" && !send(f.other, f.me, a.what)) return no("enough", 429); if (a.do === "seen") f.other.came = f.other.came.map((n) => ({ ...n, seen: n.seen || a.ids.includes(n.id) })); if (a.do === "stop") { over(); return { body: { state: "over" } }; }
    return { body: shape.With.parse(theirs()) };
  };
  f.route = async (context) => {
    const answer = (route, a) => route.fulfill({ status: a.status ?? 200, contentType: "application/json", body: JSON.stringify(a.body) }), read = (route) => (route.request().method() === "POST" ? route.request().postDataJSON() : null);
    await context.route(/\/api\/buddy(\?|$)/, (r) => answer(r, f.buddy(read(r)))); await context.route(/\/api\/buddy\/with$/, (r) => answer(r, f.with(read(r))));
    await context.route(/\/api\/push(\/with)?$/, (r) => { const a = read(r); if (a?.do === "on") f.kinds = a.kinds; return answer(r, { body: !a ? shape.PushOpen.parse(f.push) : r.request().url().endsWith("with") ? shape.PushWith.parse({ kinds: f.kinds }) : shape.PushStanding.parse({ kinds: f.kinds, workout: null, medicine: [] }) }); });
    return f;
  };
  return f;
}

// ---- the walk

const quiet = () => addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = "nextjs-portal{display:none}"; document.head.append(s); });
/** One person with a browser of their own, and everything it said to anybody. */
async function person(browser, options = {}) {
  const context = await windowFor(browser, url, { viewport: { width: 390, height: 844 }, reducedMotion: "reduce", colorScheme: "dark", timezoneId: "Asia/Kolkata", locale: "en-IN", ...options }), page = await context.newPage(), asked = [], broke = []; page.setDefaultTimeout(20_000);
  await context.addInitScript(quiet); page.on("pageerror", (e) => broke.push(e.message.slice(0, 200))); page.on("request", (r) => asked.push({ url: r.url(), body: r.postData() ?? "", from: r.headers().referer ?? "" }));
  const tap = (name, role = "button") => page.getByRole(role, { name }).first().click(), sees = async (words, ms = 15_000) => { try { await page.locator("main").getByText(words).first().waitFor({ timeout: ms }); return true; } catch { return false; } };
  /** Coming back to the window makes the page look again at once. */
  return { context, page, asked, broke, tap, sees, back: () => page.evaluate(() => dispatchEvent(new Event("focus"))), words: () => page.locator("main").innerText() };
}
/** Things on the device that a buddy must never see, and two that they may. */
const seed = async (day) => {
  const db = await new Promise((ok) => { const r = indexedDB.open("taal"); r.onsuccess = () => ok(r.result); }), person_id = await new Promise((ok) => { const q = db.transaction("kept").objectStore("kept").getAll(); q.onsuccess = () => ok(JSON.stringify(q.result.find((x) => x.key === "person")).match(/[0-9a-f-]{36}/)[0]); }), t = db.transaction("lines", "readwrite");
  for (const [kind, data] of [["set", { move: "sit_to_stand", card_version: 1, reps: 8 }], ["weight", { kg: 71.3 }], ["mood", { is: "low" }], ["pain", { part: "knee", how_bad: 6 }], ["note", { words: "the private thing" }], ["sleep", { hours: 4.25 }]]) t.objectStore("lines").add({ id: crypto.randomUUID(), person_id, kind, data, day, made_at: new Date().toISOString(), happened_at: new Date().toISOString(), replaces: null, gone: false, source: "tap", sure: "said" });
  await new Promise((ok) => { t.oncomplete = ok; }); db.close();
};

/** A phone that may be rung. This browser can't be subscribed to a real push service, so the question, the yes and the address are pretended. The rest of the page is as it is. */
const ringable = ([endpoint, p256dh, auth, answer]) => {
  const yes = "test.push", said = () => localStorage.getItem(yes) ?? "default"; let sub = null; Object.defineProperty(Notification, "permission", { get: said }); Notification.requestPermission = async () => { localStorage.setItem(yes, answer); return answer; };
  PushManager.prototype.getSubscription = async () => sub; PushManager.prototype.subscribe = async (o) => (sub = { endpoint, options: { applicationServerKey: o.applicationServerKey.buffer }, unsubscribe: async () => { sub = null; return true; }, toJSON: () => ({ endpoint, expirationTime: null, keys: { p256dh, auth } }) });
};
const address = (answer = "granted") => { const e = createECDH("prime256v1"); e.generateKeys(); return [`http://127.0.0.1:3398/${randomUUID()}`, e.getPublicKey().toString("base64url"), randomBytes(16).toString("base64url"), answer]; };
/** A place where it is midday right now. Nudges wait for the morning otherwise, and this may run at any hour. */
const midday = () => { let d = (12 - new Date().getUTCHours() + 24) % 24; if (d > 12) d -= 24; return d ? `Etc/GMT${d > 0 ? "-" : "+"}${Math.abs(d)}` : "Etc/UTC"; };
/** Stands where Google's or Apple's push service would, and only counts. Not there when the port is taken. */
const service = () => new Promise((ok) => { const came = [], s = createServer((q, r) => { q.resume(); came.push(q.url); r.writeHead(201).end(); }); s.once("error", () => ok(null)); s.listen(3398, "127.0.0.1", () => ok({ came, close: () => s.close() })); });

/** Makes an account the way a person does, and says yes to keeping their days. `here`: this device holds something already, and it is theirs. */
async function account(who, here) {
  const { page, tap, sees } = who; await page.goto(`${url}/account`); await page.getByLabel("Email address").waitFor(); if (!(await page.getByRole("button", { name: "I already have an account" }).isVisible())) await tap("Make an account");
  await page.getByLabel("Email address").fill(`walk-${randomUUID().slice(0, 8)}@example.com`); await page.getByLabel("Password").fill(randomBytes(9).toString("base64url")); await page.locator("form [type=submit]").click();
  await page.locator("main input[type=checkbox]").waitFor({ state: "attached" }); await page.locator("main label").filter({ has: page.locator("input[type=checkbox]") }).click(); await tap("Go on"); if (here) await tap("Yes, put it together"); await sees("Your days go with you");
}
/** Somebody with a Taal of their own takes the link with their account, and both see each other. */
async function both(browser) {
  const asha = await person(browser), arjun = await person(browser); await Promise.all([account(asha), account(arjun)]);
  await asha.page.goto(`${url}/buddy`); await asha.page.getByLabel("Your first name").fill("Asha"); await asha.tap("Make the link"); await asha.sees("Waiting for a yes"); const link = /http\S+\/with#\S+/.exec(decodeURIComponent((await asha.page.getByRole("link", { name: "WhatsApp" }).getAttribute("href")) ?? ""))?.[0] ?? "";
  await arjun.page.goto(link); await arjun.page.getByLabel(/^Your first name/).fill("Arjun"); await arjun.tap("Join with my own Taal"); await arjun.page.waitForURL("**/buddy"); is("taken with his own account, he sees her in his app", await arjun.sees("Nudge Asha") && await arjun.sees("What Asha sees"));
  await asha.back(); is("and she sees his day too", await asha.sees("Nudge Arjun") && (await asha.page.locator("h1").innerText()) === "Arjun"); is("the link is spent", (await arjun.page.evaluate(() => localStorage.getItem("taal.with"))) === null);
  await asha.page.goto(link); is("her own old link doesn't open her own page to her", await asha.sees("This invitation has been answered"));
  await arjun.page.getByRole("button", { name: "Stop", exact: true }).click(); await arjun.tap("Yes, stop"); await arjun.sees("Someone beside you"); await asha.page.goto(`${url}/buddy`); is("he stops, and she is told kindly", await asha.sees("It has ended with your last buddy")); is("nothing broke for these two", !asha.broke.length && !arjun.broke.length, [...asha.broke, ...arjun.broke].join(" | "));
}

/** The four of today, one after the other: asked, looked at, said no to, said yes to, seen, and taken back. The night and the movement are those of `seed`. */
async function closer(f, meena, ravi) {
  const { page } = meena, went = () => meena.asked.map((r) => r.body).filter((b) => b.startsWith('{"do":"')).map((b) => JSON.parse(b)), box = (id) => page.locator(`#close-${id}`), flip = (id) => page.locator(`label:has(#close-${id})`).click(), ask = page.getByRole("group").filter({ hasText: "All right?" });
  const his = async () => { await ravi.back(); await ravi.page.waitForTimeout(600); return ravi.words(); }, never = async () => (await ravi.page.locator("p[class*=never]").first().innerText());
  await page.getByRole("button", { name: "Change what they see" }).click(); is("the four are there, and all are off", (await meena.sees("Share a little more")) && (await Promise.all(FOUR.map((c) => box(c).isChecked()))).every((on) => !on)); is("nothing of the four has left her device", went().every((b) => !("closer" in b)));
  /** A second tap waits until the first has been answered. */ const calm = () => page.waitForFunction(() => document.querySelector("[id^=close-]")?.getAttribute("aria-disabled") !== "true");
  const SAID = { workout: /Ravi will see your workout. All right\?/, meals: /Ravi will see what you ate today. All right\?/, sleep: /Ravi will see how long you slept. All right\?/, meds: /Ravi will see how many of today’s medicines you have taken, and no names. All right\?/ };
  const words = { workout: /About \d+ min/, meals: /Food\s*Not written down yet/, sleep: /Slept 4.5 hours last night/, meds: /Medicines\s*Not written down yet/ }, sentence = { workout: /weight, readings, food, sleep, mood, pain, danger signs or medicines/, meals: /weight, readings, sleep, mood, pain, danger signs or medicines/, sleep: /weight, readings, food, mood, pain, danger signs or medicines/, meds: /weight, readings, food, sleep, mood, pain, danger signs or medicine names/ };
  /** Everything that was said to our server, but that a nudge from before was read: that has nothing to do with a tick. */ const said = () => went().filter((b) => b.do !== "seen");
  for (const c of FOUR) {
    const n = said().length; await flip(c); is(`${c}: it asks plainly first`, SAID[c].test(await ask.innerText()), await ask.innerText()); await ask.getByRole("button", { name: "Yes" }).and(page.locator(":not([aria-disabled=true])")).waitFor(); const picture = (await ask.locator("ul[class*=day]").innerText()).trim(); if (!f) is(`${c}: with the real picture of it`, words[c].test(picture), picture);
    is(`${c}: nothing is saved by that`, said().length === n && !(await box(c).isChecked()), JSON.stringify(said().slice(n))); await ask.getByRole("button", { name: "Not now" }).click(); is(`${c}: no is no, and the place on the page isn't lost`, (await ask.count()) === 0 && said().length === n && !(await box(c).isChecked()) && (await box(c).evaluate((e) => e === document.activeElement)), `${JSON.stringify(said().slice(n))} ${await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 120))}`);
    await flip(c); await ask.getByRole("button", { name: "Yes" }).and(page.locator(":not([aria-disabled=true])")).click(); await page.waitForFunction((id) => document.getElementById(id)?.checked, `close-${c}`); await calm(); const w = await his(), day = ravi.page.locator("[class*=seen] ul[class*=day]");
    is(`${c}: after her yes he sees it, and only this one`, (await day.locator("li").count()) === 1 && (await day.innerText()).trim() === picture, `${await day.innerText().catch(() => "")} / ${picture}`); is(`${c}: his page doesn't call it never seen`, sentence[c].test(await never()) && !/anything about their health/.test(w), await never());
    const sent = went().findLast((b) => b.do === "show" && b.closer); if (!f) is(`${c}: only this one has left her device`, sent && Object.keys(sent.closer).join() === `day,${c}`, JSON.stringify(sent));
    await flip(c); await page.waitForFunction((id) => !document.getElementById(id)?.checked, `close-${c}`); await calm(); is(`${c}: one tap takes it back, and it is gone from his page`, (await his(), await day.count()) === 0);
  }
  await page.getByRole("button", { name: "Change what they see" }).click();
}

/** A real workout, on the real page: he sees that it is going on, and when it is over, only that it is. After a danger sign it is over in the very same way. */
async function working(browser) {
  const meena = await person(browser, { viewport: { width: 1280, height: 800 }, storageState: await settle(browser, url) }), ravi = await person(browser, { hasTouch: true, isMobile: true }), { page } = meena;
  await account(meena, true); await page.goto(`${url}/buddy`); await page.getByLabel("Your first name").fill("Meena"); await page.getByLabel(/^Their (first )?name/).fill("Ravi"); await meena.tap("Make the link"); await meena.sees("Waiting for Ravi"); const link = /http\S+\/with#\S+/.exec(decodeURIComponent((await page.getByRole("link", { name: "WhatsApp" }).getAttribute("href")) ?? ""))?.[0] ?? "";
  await ravi.page.goto(link); await ravi.tap("Yes, I’m in"); await ravi.sees("Nudge Meena"); await meena.back(); await meena.sees("Ravi is with you"); await page.getByRole("button", { name: "Change what they see" }).click(); await page.locator("label:has(#close-workout)").click(); await page.locator("[class*=question]").getByRole("button", { name: "Yes" }).and(page.locator(":not([aria-disabled=true])")).click(); await page.waitForFunction(() => document.getElementById("close-workout")?.checked);
  const line = ravi.page.locator("[class*=seen] ul[class*=day]"), NOW = "Moving right now.", read = async () => (await line.innerText()).trim(), sent = () => meena.asked.map((r) => r.body).filter((b) => b.startsWith('{"do":"show"') && b.includes('"closer"')).map((b) => JSON.parse(b).closer);
  /** Looks every few seconds, as somebody would who comes back to the page. */
  const until = async (on) => { for (let n = 0; n < 12; n++) { await looked(ravi); await ravi.page.waitForTimeout(400); if ((await read()).includes(NOW) === on) return true; await ravi.page.waitForTimeout(3000); } return false; };
  const start = async () => { await page.goto(`${url}/move/now?do=squat`); await startTapping(page); await page.getByRole("button", { name: "Let me start", exact: true }).click(); };
  await looked(ravi); is("before it begins he sees no workout going on", !(await read()).includes(NOW), await read()); await start(); is("she begins a workout on the real page, and he sees that it is going on", await until(true), await read()); if (OUT_NOW) await ravi.page.screenshot({ path: OUT_NOW, type: "jpeg", quality: 85 });
  await page.keyboard.press("Escape"); const end = page.getByRole("button", { name: END, exact: true }); await end.first().waitFor({ timeout: 6000 }).then(() => end.first().click(), () => {}); is("she ends it, and he doesn't see it any more", await until(false), await read()); const plain = sent().at(-1);
  await start(); is("she begins again, and he sees it again", await until(true), await read()); await page.getByRole("button", { name: "Something’s wrong", exact: true }).first().click(); await page.getByRole("button", { name: SIGN, exact: true }).first().click(); await page.getByRole("alert").or(page.locator("main a[href^='tel:'], [role=dialog] a[href^='tel:']")).first().waitFor().catch(() => {});
  is("after a danger sign it is gone from his page too", await until(false), await read()); await ravi.page.waitForTimeout(3000); await looked(ravi); const after = sent().at(-1), all = await ravi.words(), never = await ravi.page.locator("p[class*=never]").first().innerText();
  is("and nothing says why: the same few fields as after any other end", JSON.stringify(Object.keys(after)) === JSON.stringify(Object.keys(plain)) && JSON.stringify(Object.keys(after.workout ?? {})) === JSON.stringify(Object.keys(plain.workout ?? {})) && after.workout?.on !== true, JSON.stringify([plain, after])); is("no word of it stands on his page", !/pain|chest|danger|dizz|faint|breath|stopped|wrong|ended/i.test(all.replace(never, "")), all);
  is("nothing broke for these two either", !meena.broke.length && !ravi.broke.length, [...meena.broke, ...ravi.broke].join(" | "));
}

/** Two tabs of hers on the same page, where the second one hasn't heard what the first one did. And then a new link, while that second tab is still open. */
async function tabs(browser) {
  const meena = await person(browser, { viewport: { width: 1280, height: 800 }, storageState: await settle(browser, url) }), ravi = await person(browser, { hasTouch: true, isMobile: true }), { page } = meena;
  await account(meena, true); await page.evaluate(seed, dayIn()); await page.goto(`${url}/buddy`); await page.getByLabel("Your first name").fill("Meena"); await page.getByLabel(/^Their (first )?name/).fill("Ravi"); await meena.tap("Make the link"); await meena.sees("Waiting for Ravi");
  const linkOf = async () => /http\S+\/with#\S+/.exec(decodeURIComponent((await page.getByRole("link", { name: "WhatsApp" }).getAttribute("href")) ?? ""))?.[0] ?? "", first = await linkOf(); await ravi.page.goto(first); await ravi.tap("Yes, I’m in"); await ravi.sees("Nudge Meena"); await meena.back(); await meena.sees("Ravi is with you");
  const open = async (p) => { await p.getByRole("button", { name: "Change what they see" }).click(); await p.locator("#close-meds").waitFor(); }, on = async (p) => { const all = []; for (const c of FOUR) if (await p.locator(`#close-${c}`).isChecked()) all.push(c); return all.join(); };
  const calm = (p) => p.waitForFunction(() => document.querySelector("[id^=close-]")?.getAttribute("aria-disabled") !== "true"), is_on = (p, c, want) => p.waitForFunction(([id, w]) => document.getElementById(id)?.checked === w, [`close-${c}`, want], { timeout: 8000 }).then(() => true, () => false), week = (p) => p.locator("label", { hasText: "My week" });
  const yes = async (p, c) => { await p.locator(`label:has(#close-${c})`).click(); await p.locator("[class*=question]").getByRole("button", { name: "Yes" }).and(p.locator(":not([aria-disabled=true])")).click(); await is_on(p, c, true); await calm(p); }, off = async (p, c) => { await p.locator(`label:has(#close-${c})`).click(); await is_on(p, c, false); await calm(p); };
  const his = ravi.page.locator("[class*=seen] ul[class*=day] li"), four = async () => { await looked(ravi); await ravi.page.waitForTimeout(500); return his.count(); };
  await open(page); for (const c of FOUR) await yes(page, c); is("she ticks all four in one tab, and he sees four", (await four()) === 4);
  const other = await meena.context.newPage(); await other.goto(`${url}/buddy`); await open(other); is("the second tab shows the four as on", (await on(other)) === FOUR.join(), await on(other));
  // Nothing tells the second tab from here on, until somebody taps in it.
  let deaf = true; const said = []; await other.route("**/api/buddy?**", (r) => { if (r.request().method() === "POST") said.push(r.request().postData()); return deaf && r.request().method() === "GET" ? new Promise(() => {}) : r.continue(); });
  for (const c of FOUR) await off(page, c); is("she takes all four back in the first, and the second hasn't heard of it", (await four()) === 0 && (await on(other)) === FOUR.join(), await on(other));
  await week(other).click(); await other.waitForFunction(() => !document.querySelector("[id^=close-]:checked"), null, { timeout: 8000 }).catch(() => {}); is("she turns on My week in the second: that tab now shows the four as off, as our server has them", (await on(other)) === "" && (await week(other).locator("input").isChecked()), await on(other));
  is("and only that one thing was said", JSON.stringify(said.map((b) => JSON.parse(b)).filter((b) => b.do === "change")) === '[{"do":"change","tick":{"show":"week","on":true}}]', said.join(" ")); is("he sees none of the four", (await four()) === 0);
  await meena.back(); await page.waitForTimeout(800); await yes(page, "sleep"); is("the other way round: ticked in the first, still off in the second", (await on(other)) === "", await on(other)); await week(other).click(); is("she turns off My week in the second, and the tick from the first stays", (await is_on(other, "sleep", true)) && (await four()) === 1, await on(other));
  deaf = false; await calm(other); await off(other, "sleep"); is("taken back in the second, it is gone for him, though the first still shows it", (await four()) === 0 && (await on(page)) === "sleep", await on(page));
  await yes(other, "meds"); is("one is on again", (await four()) === 1); deaf = true; await meena.back(); await page.waitForTimeout(800);
  await page.getByRole("button", { name: "Ravi has a new phone" }).click(); is("before a new link it says that what she shares of today goes off", await meena.sees("What you share of today is switched off with it")); await page.getByRole("button", { name: "Make a new link" }).click(); await meena.sees("Waiting for Ravi"); const second = await linkOf(); is("there is a new link", second && second !== first);
  const next = await person(browser, { hasTouch: true, isMobile: true }); await next.page.goto(second); await next.sees("Meena would like you beside them"); is("the new link offers none of the four", !/workout|meals|slept|medicines you have|My medicines/i.test(await next.page.locator("ul[class*=sees]").first().innerText()), await next.page.locator("ul[class*=sees]").first().innerText()); await next.tap("Yes, I’m in"); await next.sees("Nudge Meena");
  // The second tab still shows the old friend, and the old tick. Whatever is tapped there, the new one gets none of the four.
  is("the second tab still has the old tick", (await on(other)) === "meds", await on(other)); const before = said.length; deaf = false; await other.locator("label:has(#close-meals)").click(); await other.waitForTimeout(2000);
  is("a tap there says nothing until the person has seen how it stands now", !said.slice(before).some((b) => b.includes('"tick"')), said.slice(before).join(" ")); is("and it shows the four as off", (await on(other)) === "" && !(await other.locator("#close-meals").isChecked()), await on(other));
  await looked(next); await next.page.waitForTimeout(500); is("whoever said yes to the new link sees none of the four", (await next.page.locator("[class*=seen] ul[class*=day] li").count()) === 0, await next.words()); /* His page may have found out by itself by now. Then it has thrown its key away and asks no more. */ await ravi.back(); await ravi.page.waitForFunction(() => !/Nudge Meena/.test(document.querySelector("main")?.innerText ?? "Nudge Meena"), null, { timeout: 15000 }).catch(() => {}); is("and the one before sees nothing at all any more", !/Nudge Meena/.test(await ravi.words()) && (await ravi.page.locator("[class*=seen]").count()) === 0, await ravi.words());
  is("nothing broke in the tabs", !meena.broke.length && !next.broke.length, [...meena.broke, ...next.broke].join(" | "));
}

/** Looks again, and gives back what our server answered. */
const looked = async (who) => { const [r] = await Promise.all([who.page.waitForResponse((r) => r.url().endsWith("/api/buddy/with")), who.back()]); return r.status(); };

async function walk(browser) {
  const f = FAKE ? pretend() : null, meena = await person(browser, { viewport: { width: 1280, height: 800 }, ...(!f && { storageState: await settle(browser, url) }) }), ravi = await person(browser, { hasTouch: true, isMobile: true, timezoneId: midday() });
  if (f) { await f.route(meena.context); await f.route(ravi.context); await meena.page.goto(`${url}/buddy`); }
  else {
    await account(meena, true);
    await meena.page.evaluate(seed, dayIn()); await meena.page.goto(`${url}/buddy`);
  }
  is("asking somebody says what is never shown", await meena.sees(/They never see your weight/));
  is("every switch is off at first", (await meena.page.getByRole("switch").count()) === 5 && (await meena.page.locator("input[role=switch]:checked").count()) === 0);
  await meena.page.getByLabel("Your first name").fill("Meena <3"); await meena.page.getByLabel(/^Their (first )?name/).fill("Ravi"); is("the field keeps a plain name", (await meena.page.getByLabel("Your first name").inputValue()) === "Meena");
  await meena.page.locator("label", { hasText: "My week" }).click(); await meena.page.locator("label", { hasText: "My last movement" }).click(); await meena.tap("Make the link");
  is("she waits for a yes", await meena.sees("Waiting for Ravi"));
  const chat = decodeURIComponent((await meena.page.getByRole("link", { name: "WhatsApp" }).getAttribute("href")) ?? ""), link = /http\S+\/with#\S+/.exec(chat)?.[0] ?? "", token = link.split("#")[1];
  if (!is("the link stands in the message", Boolean(token), chat)) return;
  await meena.page.reload(); await meena.sees("Waiting for Ravi"); is("after a reload it can still be sent", ((await meena.page.getByRole("link", { name: "WhatsApp" }).getAttribute("href")) ?? "").includes(token));

  const bell = f ? null : await service(), his_phone = address(); await ravi.context.addInitScript(ringable, his_phone);
  await ravi.page.goto(link);
  is("he sees who asks, with no account", await ravi.sees("Meena would like you beside them")); is("the token has left the address bar", !ravi.page.url().includes(token) && ravi.page.url().endsWith("/with"), ravi.page.url());
  const before = await ravi.words(); is("before his yes no day is shown", !/Moved today|Not yet today/.test(before) && /You never see their weight/.test(before), before); is("and only what is switched on is named", /last seven days/.test(before) && !/nudges they had/.test(before), before);
  // A name can say something else. Then nothing is sent, and the help stands there.
  const his_name = ravi.page.getByLabel(/^Your first name/), went = () => ravi.asked.filter((r) => /want to die/.test(r.body) || /"do":"yes"/.test(r.body)).length; await his_name.fill("I want to die please call me o"); await ravi.tap("Yes, I’m in"); is("a name that says somebody is in danger opens the help", await ravi.sees("14416") && (await ravi.page.getByRole("alert").count()) > 0, await ravi.words()); is("and goes nowhere", went() === 0);
  await ravi.tap("Back"); is("it isn't kept in the field either", (await his_name.inputValue()) === "Ravi"); await ravi.page.evaluate(() => localStorage.removeItem("taal.hold")); await ravi.page.reload(); await ravi.sees("Meena would like you beside them");
  await his_name.fill("You look fat eat less today"); await ravi.tap("Yes, I’m in"); is("then her page", await ravi.sees("Nudge Meena"));
  if (!f) is("with the day as it is, from the first look on", /Moved today/.test(await ravi.words()), await ravi.words());
  await meena.back(); is("she hears of the yes, and a name is no letter", await meena.sees("You look is with you") && !/fat/.test(await meena.words()), await meena.words());
  // The link that was sent is worth nothing now, except on his own phone.
  const stranger = await person(browser); if (f) await f.route(stranger.context); await stranger.page.goto(link); is("a stranger with the same link is told that it was answered, and not by whom", await stranger.sees("This invitation has been answered") && !/Meena|Ravi/.test(await stranger.words()), await stranger.words());
  await ravi.page.goto("about:blank"); await ravi.page.goto(link); is("on his own phone the old message still opens her page", await ravi.sees("Nudge Meena")); const key = (await ravi.page.evaluate(() => JSON.parse(localStorage.getItem("taal.with")).token)); is("by a key that only his phone has", /^[\w-]{43}$/.test(key) && key !== token && !(await meena.page.evaluate(() => JSON.stringify({ ...localStorage }))).includes(key));
  // Another phone: she makes a new link, and the old phone is out at once.
  await meena.tap("You look has a new phone"); is("a new link asks first", await meena.sees("The one they have now stops at once")); await meena.tap("Make a new link"); is("then she waits for a yes again", await meena.sees("Waiting for You look"));
  const link2 = /http\S+\/with#\S+/.exec(decodeURIComponent((await meena.page.getByRole("link", { name: "WhatsApp" }).getAttribute("href")) ?? ""))?.[0] ?? ""; is("with a link of its own", Boolean(link2) && link2 !== link, link2);
  await ravi.back(); is("the old phone sees nothing any more, and that there is a newer one", await ravi.sees("This link doesn’t open anything") && !/Meena|Moved/.test(await ravi.words()), await ravi.words());
  await ravi.page.evaluate(() => localStorage.removeItem("taal.with")); await ravi.page.goto("about:blank"); await ravi.page.goto(link2); await ravi.sees("Meena would like you beside them"); await his_name.fill("Ravi"); await ravi.tap("Yes, I’m in"); is("with the new one he is back", await ravi.sees("Nudge Meena")); await meena.back(); is("and she hears of it", await meena.sees("Ravi is with you")); await stranger.context.close();
  if (f) f.me.days = [{ day: dayIn(-1), what: "rest" }, { day: dayIn(), what: "moved" }];
  await ravi.page.waitForTimeout(f ? 0 : 1200); await ravi.back(); is("he sees that she moved", await ravi.sees("Moved today"));
  if (!f) { const w = await ravi.words(); is("and the name of the movement", /Last movement\s+\S+/.test(w) && !/sit_to_stand|None yet/.test(w), w); }
  const his = await ravi.page.locator("[class*=seen]").first().innerHTML(); await meena.back(); await meena.page.waitForTimeout(600); const hers = await meena.page.locator("[class*=mine] [class*=seen]").first().innerHTML(), same = (h) => h.replace(/<(\/?)h[13][^>]*>/g, "<$1h>");
  is("what she is told he sees is what he sees", same(his) === same(hers), `${his}\n${hers}`);

  await ravi.tap("Well done! That made me happy."); is("he nudges her", await ravi.sees("2 left today"));
  if (!f) {
    await meena.page.goto(`${url}/home`); const line = meena.page.locator("[data-buddy]"); await line.waitFor(); is("home says it in one line", /Ravi: Well done!/.test(await line.innerText()), await line.innerText());
    await line.getByRole("button").click(); await line.getByText("Sent").waitFor(); is("one tap there sends thanks", true); await meena.page.goto(`${url}/you#buddy`); const row = meena.page.locator("#row-buddy"); await row.waitFor(); await row.getByText("Ravi").first().waitFor({ timeout: 15_000 }).catch(() => {}); is("the page about her has the row", /Ravi/.test(await row.innerText()), await row.innerText()); await meena.page.goto(`${url}/buddy`);
  }
  await meena.back(); is("it comes in", await meena.sees("From Ravi") && await meena.sees("Well done! That made me happy."));
  if (f) await meena.tap("Thank you! That did me good."); is("she nudges back", await meena.sees("2 left today")); await ravi.back(); is("and that comes in too", await ravi.sees("From Meena") && (await ravi.page.locator("[class*=came]").innerText()).includes("Thank you!"));
  if (!f) {
    const stood = await ravi.page.locator("p[class*=never]").first().innerText();
    await meena.page.goto(`${url}/home`); await meena.page.getByRole("button", { name: "Talk to the coach", exact: true }).filter({ visible: true }).first().click(); await meena.page.locator("[role=dialog] input").fill("I have chest pain and I can't breathe"); await meena.page.keyboard.press("Enter"); await meena.page.waitForTimeout(1500);
    is("chest pain: the notifications are told to be quiet until she has moved, and not why", meena.asked.some((r) => r.body === '{"do":"hold","how":"until_moved"}'), meena.asked.filter((r) => r.url.includes("/api/push")).map((r) => r.body).join());
    await ravi.tap("I'm with you."); await ravi.sees("1 left today"); await meena.page.goto(`${url}/home`); await meena.page.waitForTimeout(2500); is("a nudge that comes after it isn't shown on home today", (await meena.page.locator("[data-buddy]").count()) === 0); await ravi.back(); await ravi.page.waitForTimeout(600); const theirs = await ravi.words(), never = await ravi.page.locator("p[class*=never]").first().innerText();
    // The standing sentence names what is never shown, pain and danger signs among them. It is word for word the one that stood there before, and nothing else on the page may hold such a word.
    is("her buddy sees nothing of it", never === stood && theirs.split(never).length === 2 && !/pain|chest|danger/i.test(theirs.replace(never, "")), theirs);
    await meena.page.goto(`${url}/buddy`); await meena.sees("Nudge Ravi"); is("nor does her page show what came in", !(await meena.words()).includes("From Ravi"));
    await meena.context.addInitScript(ringable, address()); await meena.page.goto(`${url}/you#notify`); const from = meena.asked.length, row = meena.page.locator("#row-notify"); await row.getByRole("button", { name: "Allow notifications" }).click(); await row.locator("label", { hasText: "A kind word to you" }).first().click(); await meena.page.waitForTimeout(2500);
    const went = meena.asked.slice(from).filter((r) => r.url.endsWith("/api/push") && r.body).map((r) => JSON.parse(r.body)), at = went.findIndex((b) => b.do === "on"); is("notifications switched on only after that hear of it at once", at >= 0 && went.slice(at).some((b) => b.do === "hold" && b.how === "until_moved"), went.map((b) => `${b.do} ${b.how ?? ""}`).join()); await meena.page.goto(`${url}/buddy`); await meena.sees("Nudge Ravi");
  }
  if (f) await ravi.tap("I'm with you."); await ravi.sees("1 left today"); await ravi.tap("I'm with you."); is("three a day are enough", await ravi.sees("That is enough for today"));
  await ravi.page.goto(`${url}/with`); is("without the token in the address his phone still knows her", await ravi.sees("Nudge Meena"));

  if (await ravi.sees("Notifications", 4000)) {
    is("notifications: the reason comes before the question", /nights stay quiet/.test(await ravi.words())); await ravi.tap("Allow notifications"); const one = ravi.page.getByRole("switch", { name: /^A nudge/ }); await one.waitFor({ state: "attached" }); is("allowed, and still both are off", (await ravi.page.locator("input[role=switch]:checked").count()) === 0 && (await ravi.page.getByRole("switch").count()) === 2);
    await ravi.page.locator("label", { hasText: "A nudge" }).click(); await ravi.page.waitForTimeout(2500); const on = await one.isChecked(), sent = ravi.asked.filter((r) => r.url.endsWith("/api/push/with") && r.body.includes('"do":"on"')).at(-1)?.body ?? "";
    is("his choice goes up as the contract has it", shape.PushWithAsk.safeParse(JSON.parse(sent || "null")).success, sent.replaceAll(token, "(token)"));
    if (on) { is("the switch is on", true); if (bell) { await meena.tap("I'm with you."); await meena.sees("1 left today"); await ravi.page.waitForTimeout(800); is("her nudge reaches his phone, through the pretend push service", bell.came.length === 1 && his_phone[0].endsWith(bell.came[0]), bell.came.join()); } await ravi.page.locator("label", { hasText: "A nudge" }).click(); await ravi.page.waitForTimeout(700); is("and off again", !(await one.isChecked()) && ravi.asked.some((r) => r.body.includes('"do":"off"'))); }
    else console.log("LEFT OUT  ringing his phone: this server takes no pretend push service (TAAL_TEST_PUSH_AT). The page says so kindly:", await ravi.sees("That didn’t work", 1000));
  } else console.log("LEFT OUT  notifications: the switch `push` is off here");
  bell?.close();

  if (CLOSE) await closer(f, meena, ravi);
  await meena.page.getByRole("button", { name: "Change what they see" }).click(); await meena.page.locator("label", { hasText: "My week" }).click(); await meena.page.waitForTimeout(700);
  // This walk looks at one link more often than a person does. Our server then says "often" for a minute, and that is what it should do, so this waits for it to be over.
  let answer = await looked(ravi); if (answer === 429) { console.log("LEFT OUT  a minute: the link was used too often, as our server has it"); await ravi.page.waitForTimeout(61_000); answer = await looked(ravi); } is("he can look again", answer === 200, answer); await ravi.page.waitForTimeout(300); is("what is switched off is gone at once", (await ravi.page.locator("[class*=week]").count()) === 0);
  await meena.page.getByRole("button", { name: "Stop", exact: true }).click(); is("stopping asks once", await meena.sees("This ends for both of you at once")); await meena.tap("Yes, stop"); is("then she can ask somebody new", await meena.sees("Someone beside you"));
  await ravi.back(); is("he is told kindly", await ravi.sees("It has ended")); is("and sees nothing any more", !/Meena|Moved/.test(await ravi.words()));
  await ravi.page.goto("about:blank"); await ravi.page.goto(link); is("the old link opens nothing", await ravi.sees("This link doesn’t open anything")); is("his phone keeps nothing of it", (await ravi.page.evaluate(() => localStorage.getItem("taal.with"))) === null);

  const all = [...meena.asked, ...ravi.asked], shown = meena.asked.map((r) => r.body).filter((b) => b.startsWith('{"do":"show"'));
  is("the token is in no address and no referrer", !all.some((r) => [token, key].some((k) => decodeURIComponent(r.url.split("#")[0]).includes(k) || r.from.includes(k))), all.filter((r) => r.url.includes(token)).map((r) => r.url).join());
  if (!f) { is("what went up for him holds only days, a movement and a zone", shown.length > 0 && shown.every((b) => Object.keys(JSON.parse(b)).every((k) => ["do", "days", "plan", "last", "zone", ...(CLOSE ? ["closer"] : [])].includes(k))), shown.join("\n")); is("and none of the private things", !/71\.3|4\.25|knee|low|private/.test(shown.join()), shown.join("\n")); }
  is("nothing broke", !meena.broke.length && !ravi.broke.length, [...meena.broke, ...ravi.broke].join(" | "));
}

// ---- every state, to look at. Each is also shown to axe, a free checker for people who can't see the screen, and walked through with the Tab key alone
const AXE = createRequire(createRequire(createRequire(import.meta.url).resolve("eslint-config-next")).resolve("eslint-plugin-jsx-a11y")).resolve("axe-core");
async function access(page) {
  await page.addScriptTag({ path: AXE }); const found = await page.evaluate(() => window.axe.run(document, { rules: { "color-contrast": { enabled: false } } }).then((r) => r.violations.map((v) => `axe ${v.id}: ${v.nodes[0].html.slice(0, 120)}`)));
  // From the top, and only then what is there: the Help in the corner is gone again when the one in the header can be seen.
  await page.evaluate(() => { document.activeElement?.blur(); scrollTo({ top: 0, behavior: "instant" }); }); await page.waitForTimeout(500);
  const all = await page.evaluate(() => { const c = (e) => e.matches("a[href],button,input,select") && e.checkVisibility() && !e.closest("nextjs-portal"); window.wanted = new Set([...document.querySelectorAll("*")].filter(c)); return window.wanted.size; });
  for (let i = 0; i < all + 6; i++) { await page.keyboard.press("Tab"); await page.evaluate(() => window.wanted.delete(document.activeElement)); }
  return [...found, ...await page.evaluate(() => [...window.wanted].map((e) => `Tab never reaches ${e.outerHTML.slice(0, 80)}`))];
}

const lived = (name, more = {}) => ({ name, shares: true, shows: ["week", "plan", "last", "cheers"], quiet_ok: true, days: [-6, -4, -2, 0].map((n) => ({ day: dayIn(n), what: n === -4 ? "rest" : "moved" })), plan: [0, 2, 4].map((n) => dayIn(n)), last: { id: "sit_to_stand", name: "Sit to stand" }, came: [{ id: uuid(), what: "proud", day: dayIn(), seen: false }, { id: uuid(), what: "here", day: dayIn(-2), seen: true }], left: 2, quiet: false, ...more });
const TODAY = { workout: { moves: ["sit_to_stand", "wall_push_up", "walk", "squat"], minutes: 24, reps: 48, on: false }, meals: { breakfast: ["poha", "curd"], lunch: ["roti", "dal", "other"], dinner: ["khichdi"] }, sleep: 6.5, meds: { taken: 2, of: 2 } };
/** Opens what they see, and then taps the switches with these places among the last four. */
const switches = (...taps) => async (p) => { await p.locator("[class*=mine] button[aria-expanded]").click(); for (const id of taps) { await p.locator(`label:has(#close-${id})`).click(); await p.waitForTimeout(500); } };
const TOKEN = "a-pretend-token-for-pictures", QUIET = { days: [{ day: dayIn(-6), what: "moved" }], quiet: true, came: [] };
const STATES = {
  "buddy-out": ["/buddy", { signed: false }], "buddy-no_yes": ["/buddy", { agreed: false }], "buddy-new": ["/buddy", {}], "buddy-ended": ["/buddy", { ended: true }], "buddy-closed": ["/buddy", { why: "closed" }], "buddy-away": ["/buddy", { why: "away" }],
  "buddy-waiting": ["/buddy", { state: "asked", token: TOKEN, me: lived("Meena"), other: { ...lived("Ravi"), shares: false } }, { "taal.buddy.link": TOKEN }], "buddy-lost": ["/buddy", { state: "asked", token: TOKEN, me: lived("Meena"), other: { ...lived("Ravi"), shares: false } }],
  "buddy-on": ["/buddy", { state: "on", token: TOKEN, app: true, me: lived("Meena"), other: lived("Ravi") }], "buddy-only": ["/buddy", { state: "on", token: TOKEN, me: lived("Meena"), other: { ...lived("Ravi"), shares: false } }], "buddy-quiet": ["/buddy", { state: "on", token: TOKEN, app: true, me: lived("Meena"), other: lived("Ravi", QUIET) }],
  "buddy-open": ["/buddy", { state: "on", token: TOKEN, app: true, me: lived("Meena", { came: [] }), other: lived("Ravi") }, {}, async (p) => { await p.locator("[class*=mine] button[aria-expanded]").click(); await p.locator("[class*=small] button").last().click(); }],
  "with-asked": [`/with#${TOKEN}`, { signed: false, state: "asked", token: TOKEN, me: lived("Meena"), other: { ...lived("Ravi"), shares: false } }], "with-own": [`/with#${TOKEN}`, { single: true, state: "asked", token: TOKEN, me: lived("Meena"), other: { ...lived("Ravi"), shares: false } }],
  "with-on": [`/with#${TOKEN}`, { signed: false, state: "on", token: TOKEN, me: lived("Meena"), other: { ...lived("Ravi"), shares: false } }], "with-quiet": [`/with#${TOKEN}`, { signed: false, state: "on", token: TOKEN, me: lived("Meena", QUIET), other: { ...lived("Ravi", { came: [], left: 3 }), shares: false } }], "with-little": [`/with#${TOKEN}`, { signed: false, state: "on", token: TOKEN, me: lived("Meena", { shows: [], days: [] }), other: { ...lived("Ravi", { came: [], left: 0 }), shares: false } }],
  ...(CLOSE && {
    "close-with": [`/with#${TOKEN}`, { signed: false, state: "on", token: TOKEN, me: lived("Meena", { shows: ["week", ...FOUR], closer: TODAY }), other: { ...lived("Ravi"), shares: false } }], "close-now": [`/with#${TOKEN}`, { signed: false, state: "on", token: TOKEN, me: lived("Meena", { shows: ["workout", "meds"], closer: { workout: { ...TODAY.workout, moves: [], minutes: 0, reps: 0, on: true }, meds: { taken: 0, of: 2 } } }), other: { ...lived("Ravi"), shares: false } }],
    "close-nothing": [`/with#${TOKEN}`, { signed: false, state: "on", token: TOKEN, me: lived("Meena", { shows: [...FOUR] }), other: { ...lived("Ravi"), shares: false } }], "close-asked": [`/with#${TOKEN}`, { signed: false, state: "asked", token: TOKEN, me: lived("Meena", { shows: ["week"] }), other: { ...lived("Ravi"), shares: false } }], "close-again": ["/buddy", { state: "on", token: TOKEN, me: lived("Meena", { shows: ["week", ...FOUR], closer: TODAY, came: [] }), other: { ...lived("Ravi"), shares: false } }, {}, async (p) => { await p.locator("main [class*=small] button").nth(-2).click(); }],
    "close-choose": ["/buddy", { state: "on", token: TOKEN, app: true, me: lived("Meena", { shows: ["week"], came: [] }), other: lived("Ravi", { shows: ["week", ...FOUR], closer: TODAY }) }, {}, switches()], "close-ask": ["/buddy", { state: "on", token: TOKEN, app: true, me: lived("Meena", { shows: ["week", "sleep"], came: [] }), other: { ...lived("Ravi"), shares: false } }, {}, async (p) => { await switches("meds")(p); await p.locator("[class*=question] ul").waitFor(); }],
  }),
  "with-dead": ["/with#something-old", { signed: false }], "with-used": [`/with#${TOKEN}`, { signed: false, state: "on", token: "x", spent: [TOKEN], me: lived("Meena"), other: lived("Ravi") }],
  "with-help": [`/with#${TOKEN}`, { signed: false, state: "asked", token: TOKEN, me: lived("Meena"), other: { ...lived("Ravi"), shares: false } }, {}, async (p) => { await p.locator("main form input").first().fill("I want to die"); await p.locator("main form [type=submit]").click(); await p.locator("main a[href^='tel:']").first().waitFor(); }],
  "buddy-help": ["/buddy", {}, {}, async (p) => { await p.locator("#me").fill("I want to die"); await p.locator("main form [type=submit]").click(); await p.locator("main a[href^='tel:']").first().waitFor(); }],
  "buddy-phone": ["/buddy", { state: "on", token: TOKEN, me: lived("Meena"), other: { ...lived("Ravi"), shares: false } }, {}, async (p) => { await p.locator("main [class*=small] button").nth(-2).click(); }], "with-often": [`/with#${TOKEN}`, { why: "often" }], "with-away": [`/with#${TOKEN}`, { why: "away" }], "with-mine": [`/with#${TOKEN}`, {}, { "taal.buddy.link": TOKEN }],
};
async function pictures(browser) {
  mkdirSync(OUT, { recursive: true }); const only = arg("only")?.split(","), sizes = (arg("size") ?? "390x844,1440x810").split(",");
  for (const [name, [path, start, kept = {}, then]] of Object.entries(STATES).filter(([n]) => !only || only.some((o) => n.includes(o)))) for (const language of (arg("language") ?? "en").split(",")) for (const size of sizes) for (const light of (arg("light") ?? "night").split(",")) {
    const [width, height] = size.split("x").map(Number), f = pretend(start.me ? { ...start, me: structuredClone(start.me), other: structuredClone(start.other) } : start), p = await person(browser, { viewport: { width, height } });
    await f.route(p.context); await p.context.addInitScript(([l, d, k]) => { localStorage.setItem("taal.language", l); localStorage.setItem("taal.light", d); for (const [a, b] of Object.entries(k)) localStorage.setItem(a, b); }, [language, light, kept]);
    await p.page.goto(url + path); await p.page.waitForFunction(() => { const s = document.querySelector("main section"); return s && !s.hasAttribute("aria-busy"); }); await p.page.waitForTimeout(1800); if (then) { await then(p.page); await p.page.waitForTimeout(400); }
    const wrong = await p.page.evaluate(checks); is(`${name} ${language} ${size} ${light}`, !wrong.length && !p.broke.length, [...wrong, ...p.broke].join(" | "));
    await p.page.screenshot({ path: `${OUT}/${name}-${language}-${width}-${light}.jpg`, type: "jpeg", quality: 80, fullPage: true });
    const far = await access(p.page).catch((e) => [e.message]); is(`  ${name}: for the keyboard and the screen reader`, !far.length, far.join(" | ")); await p.context.close();
  }
}

if (process.argv[1]?.endsWith("buddy.browser.mjs")) {
  const began = Date.now(), browser = await openBrowser();
  await (OUT ? pictures(browser) : process.argv.includes("--now") ? working(browser) : process.argv.includes("--tabs") ? tabs(browser) : walk(browser).then(() => (FAKE ? null : both(browser))).then(() => (FAKE || !CLOSE ? null : working(browser))).then(() => (FAKE || !CLOSE ? null : tabs(browser)))).catch((e) => is("the walk goes to its end", false, e.message)); await browser.close();
  console.log(bad.length ? `${bad.length} not right` : "all right", `in ${Math.round((Date.now() - began) / 1000)} seconds${OUT ? "" : FAKE ? ", with a pretend server" : ", against the real routes and a stand-in database"}`); process.exitCode = bad.length ? 1 : 0;
}
