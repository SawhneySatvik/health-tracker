// A computer without a graphics chip, where every picture is worked out by the processor: the body turns into small pixels there, and the way into the lesson has to stay.
//   node tests/soft.mjs [http://127.0.0.1:3310]      Costs nothing: the lines the coach says are recorded ones.
import { openBrowser } from "./pictures.browser.mjs";
const url = process.argv[2] ?? "http://127.0.0.1:3310", bad = [], is = (what, ok, more = "") => { console.log(ok ? "ok       " : "NOT RIGHT", what, ok ? "" : more); if (!ok) bad.push(what); };
const browser = await openBrowser(true);
for (const [width, height] of [[390, 844], [1280, 720]]) {
  const context = await browser.newContext({ viewport: { width, height }, permissions: ["microphone"] }), page = await context.newPage(), at = `${width}x${height}`; page.setDefaultTimeout(40_000);
  await context.addInitScript(() => localStorage.setItem("taal.language", "en"));
  await page.goto(`${url}/try`); const none = page.getByRole("button", { name: "None of these" }); await none.waitFor(); await page.waitForTimeout(12_000);
  is(`${at}: the question is still there after the picture has become a lighter one`, await none.isVisible(), (await page.locator("main").innerText()).slice(0, 300));
  if (await none.isVisible()) {
    await none.click(); is(`${at}: and the coach begins`, await page.getByText("Speaking", { exact: true }).waitFor().then(() => true, () => false), (await page.locator("body").innerText()).slice(0, 300));
    const seen = new Set(); for (let n = 0; n < 8; n++) { seen.add((await page.screenshot({ clip: width < 700 ? { x: 80, y: 60, width: 230, height: 240 } : { x: 860, y: 160, width: 260, height: 440 } })).toString("base64")); await page.waitForTimeout(900); } is(`${at}: and the picture moves`, seen.size > 2, `${seen.size} pictures`);
  }
  await context.close();
}
await browser.close(); console.log(bad.length ? `${bad.length} not right` : "all right"); process.exit(bad.length ? 1 : 0);
