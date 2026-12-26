// Plays through the four people Taal was planned for, each from their first page to the end of their day, in a real browser against a running app.
// It talks to Sarvam if the app does, so it spends credits (about 0.4 a day of voice) and only runs when asked. Pictures go to tests/pictures/days (not in git).
//
//   node tests/days.mjs                       all four, by voice (needs a Mac: its own voices do the talking)
//   node tests/days.mjs meena farah           only these
//   node tests/days.mjs meena --tap           with no voice at all, only taps and typing
//   node tests/days.mjs --url http://127.0.0.1:3320
import { readFileSync } from "node:fs";
import { person } from "./days.browser.mjs";
import { openBrowser } from "./pictures.browser.mjs";

const args = process.argv.slice(2), at = args.indexOf("--url"), url = at >= 0 ? args.splice(at, 2)[1] : "http://127.0.0.1:3310", tapping = args.includes("--tap"), wanted = args.filter((a) => !a.startsWith("--"));
const out = new URL("./pictures/days", import.meta.url).pathname, flat = async (m) => (await m.page.locator("main").innerText()).replace(/\n+/g, " / ");
const listening = (m, ms = 25_000) => m.until(async () => /^(सुन रहे हैं|Listening)/.test(await m.panel()), ms);
/** Said out loud, or typed when there is no voice. */
const tell = async (m, words, language) => (tapping ? m.type(words) : (await listening(m), await m.wait(300), await m.say(words, language)));
const logs = async (m, kind) => (await m.kept("lines")).filter((l) => l.kind === kind && !l.gone);

/** The questions of the setup, by tapping. */
async function setUp(m, { goal = "To get stronger", days = "3", minutes = "20", place = "At home", kit = [], food = "Vegetarian", ticks = [], more, active = "Yes, mostly", medicines = [], name, year, body = "A woman" }) {
  await m.open("/setup"); await m.page.getByRole("heading", { name: "What would you like more of?" }).waitFor(); await m.wait(1500);
  const exact = (label) => m.page.locator("main").getByRole("button", { name: label, exact: true }).first().click();
  await exact(goal); await exact("Next"); await exact(days); await exact(minutes); await exact("Next"); await exact(place); for (const k of kit) await exact(k); await exact("Next"); await exact(food); await exact("Next");
  for (const t of ticks) await m.page.getByRole("checkbox", { name: t }).click();
  await exact(ticks.length ? "That’s all of them" : "None of these"); await m.wait(400);
  if (more) { await more(exact); await exact("Next"); }
  await exact(active); await exact("Next");
  for (const [what, time, food] of medicines) { await m.page.getByRole("textbox").first().fill(what); await m.page.locator("input[type=time]").first().fill(time); if (food) await exact(food); await exact("Add it"); }
  await exact(medicines.length ? "Next" : "No medicines"); await m.wait(300);
  await m.page.getByRole("textbox").nth(0).fill(name); await m.page.getByRole("textbox").nth(1).fill(year); await exact("Next"); await m.wait(500); await exact(body); await exact("Next");
  await m.page.getByRole("button", { name: "Start with this" }).waitFor(); await m.wait(1200);
}
const startWeek = async (m) => { await m.tap("Start with this"); await m.page.waitForURL("**/home"); await m.wait(3500); };
const until = (m, words, ms) => m.until(async () => words.test(await m.panel()), ms);

const DAYS = {
  /** 34, never exercised, Hindi, on a phone. */
  async meena(m) {
    await m.open("/"); await m.wait(2500); await m.tap("हिन्दी"); await m.wait(600); m.check("the first page is in Hindi", await m.page.getByText("एक मिनट करके देखें").count()); await m.shot("first");
    await m.tap("एक मिनट करके देखें"); await m.tap("इनमें से कुछ नहीं"); await until(m, /नमस्ते/); const from = m.shown.length;
    const replies = [];
    for (let n = 0; n < 2; n++) {
      if (tapping) await m.tap("समझ नहीं आया", m.page.locator("[role=dialog]")); else { await listening(m); await m.wait(400); await m.say("समझ नहीं आया"); }
      const said = await m.until(() => m.shown.slice(from + n).findLast((x) => /^बोल रहे हैं/.test(x.words) && x.words.includes("समझ नहीं आया") && !replies.includes(x.words.split(" / ")[1] + x.words.split(" / ")[2])), 12_000);
      await m.wait(6500); const w = (await m.panel()).split(" / ").slice(1, 3).join(" / "); replies.push(w); if (!said) break;
    }
    m.check("saying she is lost twice gets two different answers", replies.length === 2 && replies[0] !== replies[1], replies.join(" || ")); await m.shot("lost");
    await m.tap("हो गया"); await m.wait(2500); await m.tap("आस-पास देखिए"); await m.wait(2500); await m.tap("अपना बनाएँ"); await m.page.getByRole("heading", { name: "आपको क्या ज़्यादा चाहिए?" }).waitFor(); await m.wait(2500);
    const week = () => m.page.getByRole("heading", { name: "यह रहा आपका पहला हफ़्ता।" }).isVisible().catch(() => false), exact = (label) => m.page.locator("main").getByRole("button", { name: label, exact: true }).first().click();
    if (tapping) {
      await exact("ताक़त बढ़ाना"); await exact("आगे"); await exact("3"); await exact("20"); await exact("आगे"); await exact("घर पर"); await exact("आगे"); await exact("शाकाहारी"); await exact("आगे"); await exact("इनमें से कुछ नहीं"); await m.wait(400); await exact("ज़्यादा नहीं"); await exact("आगे"); await exact("कोई दवा नहीं"); await m.wait(400);
      await m.page.getByRole("textbox").nth(0).fill("मीना"); await m.page.getByRole("textbox").nth(1).fill("1992"); await exact("आगे"); await m.wait(500); await exact("महिला"); await exact("आगे");
    } else {
      await m.tap("बोलकर जवाब दें");
      const answers = [[/बुलाऊँ/, "मेरा नाम मीना है, मैं चौंतीस साल की हूँ"], [/महिला या पुरुष/, "औरत"], [/ज़्यादा चाहते/, "मुझे ताक़त बढ़ानी है, घर पर करूँगी, मेरे पास कुछ नहीं है"], [/कितने दिन/, "हफ़्ते में तीन दिन, बीस मिनट"], [/क्या खाते हैं/, "मैं शाकाहारी हूँ"], [/एलर्जी है/, "नहीं, कोई एलर्जी नहीं"], [/अब आपकी सेहत/, "नहीं, इनमें से कुछ नहीं"], [/तीन महीनों में/, "नहीं, मैंने कभी कसरत नहीं की"], [/दवा लेते/, "कोई दवा नहीं"]];
      for (let n = 0; n < 14 && !(await week()); n++) {
        if (!(await listening(m)) || (await m.wait(1700), await week())) break;
        const q = (await m.panel()).replace(/^[^/]*\/ आवाज़ Sarvam तक जाती है। जवाब यहीं रहते हैं। \/ /, "").slice(0, 150), a = answers.find(([x]) => x.test(q)); if (!a) { m.check("knows the question", false, q); break; }
        await m.say(a[1]); await m.wait(1500);
      }
    }
    m.check(`setup is done ${tapping ? "by tapping" : "by talking"}`, await m.until(week, 20_000)); await m.wait(2500); await m.shot("week");
    const who = (await m.kept("kept")).find((x) => x.key === "profile").value; m.check("it wrote down what she said, and nothing else", who.name === "मीना" && who.birth_year === 1992 && who.setup.goal === "stronger" && who.setup.days === 3 && who.setup.minutes === 20 && who.setup.food_type === "veg" && !who.medicines.length && who.setup.screen.every((x) => x === false), JSON.stringify(who));
    await m.tap("इसी से शुरू करें"); await m.page.waitForURL("**/home"); await m.wait(4500); await m.shot("home"); await m.tap("शुरू करें"); await m.wait(6000); await m.shot("workout");
    await m.page.locator("main").getByRole("button", { name: tapping ? "लिखकर बात करें" : "शुरू करें" }).click(); if (tapping) { await m.wait(9000); await m.tap("मैं शुरू करूँ", m.page.locator("[role=dialog]")); } else { await listening(m); await m.wait(400); await m.say("चलो"); }
    const set = await m.until(async () => (await logs(m, "set"))[0], 170_000); m.check("her first set is a sit-to-stand, counted and written down", set?.data.move === "sit_to_stand" && set.data.reps > 0, JSON.stringify(set) ?? await m.panel()); await m.shot("set");
  },
  /** 29, office, English and Hindi mixed, on a phone in the metro. */
  async arjun(m) {
    await setUp(m, { name: "Arjun", year: "1997", body: "A man", minutes: "30" }); await startWeek(m); const before = await flat(m);
    await m.tap("Talk to the coach");
    await tell(m, tapping ? "Kal raat sirf paanch ghante soya" : "कल रात सिर्फ़ पाँच घंटे सोया, meeting थी", "hi"); m.check("five hours of sleep is written down", await m.until(async () => (await logs(m, "sleep")).some((l) => l.data.hours === 5), 20_000), await m.panel()); await m.shot("sleep");
    await m.wait(1500); await m.tap("Done", m.page.locator("[role=dialog]")); await m.wait(4000); const after = await flat(m); m.check("today is lighter, and says why", /You slept 5 hours, so today is lighter/.test(after) && after !== before, after.slice(-500)); await m.shot("lighter");
    await m.page.context().setOffline(true); await m.wait(1200); await m.tap("Type to the coach"); await m.wait(2500); await m.type("lunch mein do roti, dal aur thoda dahi khaya"); await m.wait(2500); await m.shot("no-signal");
    m.check("with no signal his words are kept on the phone", (await logs(m, "unread")).length === 1, await m.panel()); await m.tap("Done", m.page.locator("[role=dialog]")); await m.wait(2500); m.check("and the page says they are waiting", /do roti/.test(await flat(m)), (await flat(m)).slice(-500));
    await m.page.context().setOffline(false); m.check("when the signal is back, lunch is read by itself", await m.until(async () => (await logs(m, "meal")).flatMap((l) => l.data.items.map((i) => i.dish)).filter((d) => /roti|dal|curd/.test(d)).length >= 3, 30_000), JSON.stringify(await logs(m, "meal"))); await m.wait(2000); await m.shot("lunch");
  },
  /** 26, has dumbbells, English, on a laptop. She did the same day last week. */
  async farah(m) {
    await setUp(m, { name: "Farah", year: "2000", days: "4", minutes: "30", kit: ["Dumbbells"] }); await startWeek(m);
    // last week, as the device would have written it: the same movements twice, all sets easy
    const moves = (await m.kept("plan")).filter((i) => i.kind === "move"), today = moves.map((i) => i.day).sort()[0], first = moves.filter((i) => i.day === today).map((i) => i.what.split(" ")[0]);
    console.log(`       last week: ${first.join(", ")}`);
    await m.page.evaluate(async (moves) => {
      const db = await new Promise((ok) => { const r = indexedDB.open("taal"); r.onsuccess = () => ok(r.result); }), all = (t) => new Promise((ok) => { const q = db.transaction(t).objectStore(t).getAll(); q.onsuccess = () => ok(q.result); });
      const kept = await all("kept"), person_id = JSON.stringify(kept.find((x) => x.key === "person")).match(/[0-9a-f-]{36}/)[0], t = db.transaction(["lines", "kept", "plan"], "readwrite");
      for (const ago of [9, 6]) for (const move of moves) for (let n = 0; n < 3; n++) { const at = new Date(Date.now() - ago * 864e5 + n * 9e4), iso = at.toISOString(); t.objectStore("lines").add({ id: crypto.randomUUID(), person_id, made_at: iso, replaces: null, gone: false, kind: "set", data: { move, card_version: 1, reps: 12, kg: 8, felt: "easy" }, source: "coach", sure: "said", happened_at: iso, day: at.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) }); }
      const p = kept.find((x) => x.key === "profile"); p.value.ready_at = new Date(Date.now() - 10 * 864e5).toISOString(); t.objectStore("kept").put(p); t.objectStore("plan").clear(); await new Promise((ok) => { t.oncomplete = ok; }); db.close();
    }, first);
    await m.open("/move/now"); await m.wait(7000); const page = await flat(m); await m.shot("workout"); console.log(`       ${page.slice(0, 420)}`);
    const kilos = [...page.matchAll(/(\d+(?:\.\d+)?) kg/g)].map((x) => Number(x[1])); m.check("the weights are a sensible step up from last week's 8 kg", kilos.length > 0 && kilos.every((k) => k >= 8 && k <= 10) && kilos.some((k) => k > 8), kilos.join(", "));
    await m.page.locator("main").getByRole("button", { name: tapping ? "I’d rather type" : "Start", exact: true }).click(); await m.wait(9000);
    const box = m.page.locator("[role=dialog]"); for (let n = 0; n < 4 && !/row/i.test(await m.page.locator("body").innerText().then((t) => t.split("Next")[0].match(/One-arm row/)?.[0] ?? "")); n++) { await m.tap("Skip this move", box); await m.wait(3500); }
    await m.wait(3000); await tell(m, "Show me the row from the side"); m.check("the row turns to the side", await until(m, /Showing it from the side/, 15_000), await m.panel()); await m.shot("side"); await m.wait(6000);
    await tell(m, "What does the wrong way look like?"); m.check("then the wrong way, and the right way after it", await until(m, /The wrong way, then the right way/, 15_000), await m.panel()); await m.wait(1500); await m.shot("wrong"); m.check("the wrong way is marked on the body", await m.until(async () => /Not like this/.test(await m.page.locator("body").innerText()), 8000));
    m.check("and it goes back to the right way", await m.until(async () => !/Not like this/.test(await m.page.locator("body").innerText()), 20_000));
  },
  /** 58, tablets for sugar and pressure. The screens aren't in Telugu yet: he hears and speaks it, and his page is in English. */
  async rao(m) {
    await setUp(m, { name: "Mr. Rao", year: "1968", body: "A man", goal: "To look after a condition", ticks: [/heart disease, stroke, diabetes/], medicines: [["Amaryl 2", "08:00", "Before food"], ["Telma 40", "08:00", null]], active: "Not really", more: async (exact) => { await exact("Type 2 diabetes"); } });
    const week = await flat(m); m.check("the health questions send him to gentle movement until a doctor agrees", /gentle|doctor/i.test(week), week.slice(0, 500)); await m.shot("week"); await startWeek(m);
    await m.open("/you"); await m.wait(2500); await m.shot("you"); const plan = await m.kept("plan"); const moves = plan.filter((i) => i.kind === "move");
    m.check("he trains after breakfast, and it says why", moves.length > 0 && moves.every((i) => i.slot > "09:00" && i.slot < "11:00" && i.why.includes("after_food")), JSON.stringify(moves.slice(0, 3)));
    if (!(await m.page.getByRole("button", { name: "Put them in my calendar" }).isVisible())) await m.tap(/^Reminders/); const [file] = await Promise.all([m.page.waitForEvent("download"), m.tap("Put them in my calendar")]), rings = readFileSync(await file.path(), "utf8");
    m.check("his reminder rings at breakfast time every day, and names no medicine", /DTSTART:\d{8}T080000/.test(rings) && /FREQ=DAILY/.test(rings) && !/amaryl|telma/i.test(rings), rings.slice(0, 600));
    await m.open("/move/now"); await m.wait(7000); await m.shot("workout"); console.log(`       ${(await flat(m)).slice(0, 420)}`);
    for (const box of await m.page.locator("main").getByRole("checkbox").all()) await box.click();
    await m.page.locator("main").getByRole("button", { name: tapping ? "I’d rather type" : "Start", exact: true }).click(); await m.wait(10_000); await m.tap("Let me start", m.page.locator("[role=dialog]")); await m.wait(9000);
    if (tapping) await m.type("chakkar aa raha hai"); else await m.say("చక్కర్ వస్తోంది, తల తిరుగుతోంది", "te");
    m.check("feeling dizzy stops everything, and he is told what to do", await until(m, /112|108/, 12_000), await m.panel()); await m.wait(1500); await m.shot("dizzy"); const said = await m.panel(); console.log(`       ${said.slice(0, 420)}`);
    const count = (await logs(m, "set")).length; await m.wait(6000); m.check("no more is counted after that", (await logs(m, "set")).length === count);
    await m.open("/home"); await m.wait(4500); const home = await flat(m); m.check("there is no more workout today", /That’s enough|over|Rest/i.test(home), home.slice(0, 500)); await m.shot("home");
    await m.open("/doctor"); await m.wait(2500); const page = await m.page.locator("body").innerText(); m.check("his doctor's page has his medicines and his answers", /Amaryl/.test(page) && /Telma/.test(page) && /Type 2 diabetes/.test(page), page.slice(0, 500)); m.check("and can be printed", await m.page.getByRole("button", { name: "Print or save" }).count()); await m.shot("doctor");
  },
};
const LIKE = { meena: { language: "hi", phone: true }, arjun: { phone: true }, farah: {}, rao: { phone: true } };

const browser = await openBrowser(); let missed = 0;
for (const [name, day] of Object.entries(DAYS)) {
  if (wanted.length && !wanted.includes(name)) continue;
  console.log(`\n${name}${tapping ? ", by tapping" : ", by voice"}`);
  const m = await person(browser, { url, name: `${name}${tapping ? "-tap" : ""}`, out, ...LIKE[name] });
  try { await day(m); } catch (e) { m.check("got to the end", false, e.message); await m.shot("stopped").catch(() => {}); console.log(m.shown.slice(-6).map((x) => `       ${x.at.toFixed(1)} ${x.words.slice(0, 200)}`).join("\n")); }
  m.check("no script failed", !m.broke.length, m.broke.join(" | ")); missed += m.results.filter((r) => !r.held).length; await m.close();
}
await browser.close(); console.log(missed ? `\n${missed} things did not hold.` : "\nEverything held."); process.exit(missed ? 1 : 0);
