// Quick fingers on a slow phone: answers tapped faster than the device can write them down, and all of them still there afterwards.
//   node tests/quick.mjs [http://127.0.0.1:3310]     needs a running app, costs nothing
import { person } from "./days.browser.mjs";
import { answering, openBrowser } from "./pictures.browser.mjs";

const url = process.argv[2] ?? "http://127.0.0.1:3310", browser = await openBrowser(); let missed = 0;
const m = await person(browser, { url, name: "quick", phone: true });
/** All in one breath, with no time between them. */
const taps = (...names) => m.page.evaluate((all) => { for (const n of all) [...document.querySelectorAll("main button")].find((b) => (b.ariaLabel ?? b.textContent.trim()) === n || b.textContent.trim().startsWith(n)).click(); }, names);
const next = async () => { const b = m.page.locator("main").getByRole("button", { name: "Next", exact: true }).first(); await m.until(() => b.isEnabled(), 4000); await b.click(); }, title = (words) => m.until(async () => (await m.page.locator("h1").first().innerText()).includes(words), 12_000);
const profile = async () => (await m.kept("kept")).find((k) => k.key === "profile")?.value;
try {
  await m.open("/setup"); await title("What would you like more of?"); await m.wait(1500);
  const cdp = await m.page.context().newCDPSession(m.page); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
  const answer = answering(m.page); await answer("To get stronger"); await answer("Next"); await m.page.getByRole("button", { name: "45", exact: true }).waitFor();
  await taps("4", "20"); await m.wait(1500); let p = await profile(); m.check("days and minutes, tapped together, are both kept", p.setup.days === 4 && p.setup.minutes === 20, JSON.stringify(p.setup)); if (p.setup.days !== 4) { await taps("4"); await m.wait(900); } if (p.setup.minutes !== 20) { await taps("20"); await m.wait(900); }
  await next(); await m.page.getByRole("button", { name: "At home", exact: true }).waitFor(); await taps("At home"); await m.page.getByRole("button", { name: "Dumbbells", exact: true }).waitFor(); await next(); await m.page.getByRole("button", { name: "Vegetarian", exact: true }).waitFor(); await taps("Vegetarian"); await next();
  await m.page.getByRole("checkbox").first().waitFor(); const boxes = m.page.getByRole("checkbox"); await boxes.nth(4).click();
  // With the switch "flows" the sore places stand beside the question itself, and otherwise on the page after it.
  const beside = await m.page.locator("[data-flow]").count() > 0; if (!beside) await answer("That’s all of them");
  m.check("an injury is asked about before anything else", await m.until(async () => /knee/i.test(await m.page.locator("main").innerText()), 6000), await m.page.locator("main").innerText());
  await taps(...(beside ? ["Knee", "Lower back"] : ["knee", "lower back"])); if (beside) await answer("That’s all of them"); await m.wait(1500); p = await profile(); const where = p.concerns.filter((c) => c.kind === "injury" && c.state !== "gone").map((c) => c.what); m.check("two injuries, tapped together, are both kept", where.includes("knee") && where.includes("lower_back"), JSON.stringify(p.concerns));
} catch (e) { m.check("got to the end", false, e.message); }
m.check("no script failed", !m.broke.length, m.broke.join(" | ")); missed = m.results.filter((r) => !r.held).length;
await m.close(); await browser.close(); console.log(missed ? `\n${missed} things did not hold.` : "\nEverything held."); process.exit(missed ? 1 : 0);
