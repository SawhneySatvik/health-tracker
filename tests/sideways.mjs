// A workout on a phone held sideways, with the camera on. "Something's wrong" has to be whole and free under a finger all the way through, and "Stop" too, in three languages with short and long words.
//   node tests/sideways.mjs [http://127.0.0.1:3310] [folder for pictures]      The app with NEXT_PUBLIC_TAAL_CAMERA=on. The camera is Chrome's pretend one, so nobody is in it.
import { mkdirSync, readFileSync } from "node:fs";
import { openBrowser, settle, startTapping, windowFor } from "./pictures.browser.mjs";

const [url = "http://127.0.0.1:3310", folder] = process.argv.slice(2), bad = []; if (folder) mkdirSync(folder, { recursive: true });
const words = (f) => JSON.parse(readFileSync(new URL(`../content/words/${f}.json`, import.meta.url), "utf8")), camera = words("new/camera");
const browser = await openBrowser(false, ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"]), storageState = await settle(browser, url);
/** How much of a button a finger can really reach: seven places on it, and what lies on top there. */
const look = ([sign, stop]) => {
  const all = [...document.querySelectorAll("[role=dialog] button")], free = (name) => { const b = all.find((e) => e.textContent === name), r = b?.getBoundingClientRect(); return b && { free: [[.5, .5], [.1, .15], [.9, .15], [.1, .85], [.9, .85], [.5, .05], [.5, .95]].filter(([x, y]) => b.contains(document.elementFromPoint(r.x + r.width * x, r.y + r.height * y))).length, high: Math.round(r.height), wide: Math.round(r.width) }; };
  return { sign: free(sign), stop: free(stop), said: document.querySelector("[role=dialog] [class*=reply]")?.textContent ?? "" };
};
for (const l of ["en", "ta", "ml"]) for (const [width, height] of [[844, 390], [740, 360]]) {
  const w = words(l), context = await windowFor(browser, url, { viewport: { width, height }, serviceWorkers: "block", colorScheme: "dark", storageState }), page = await context.newPage(), moments = new Map(); page.setDefaultTimeout(60_000);
  await context.addInitScript((l) => localStorage.setItem("taal.language", l), l);
  try {
    await page.goto(`${url}/move/now?do=squat`); await startTapping(page, l); await page.getByRole("button", { name: camera["camera.start"][l], exact: true }).click(); await page.getByRole("button", { name: camera["camera.stop"][l], exact: true }).first().waitFor();
    for (const end = Date.now() + 25_000; Date.now() < end; await page.waitForTimeout(300)) { const r = await page.evaluate(look, [w["try.go.sign"], w["try.go.stop"]]); if (r.sign && (!moments.has(r.said) || moments.get(r.said).sign.free > r.sign.free)) moments.set(r.said, r); }
    // stopped, the slider for the body stands there too
    await page.getByRole("button", { name: w["try.go.stop"], exact: true }).first().click(); await page.waitForTimeout(1800); const r = await page.evaluate(look, [w["try.go.sign"], w["try.go.stop"]]); moments.set("stopped", { ...r, said: "stopped" });
  } catch (e) { bad.push(`${l} ${width}: ${e.message.split("\n")[0]}`); }
  const cut = [...moments.values()].filter((r) => r.sign.free < 7 || r.sign.high < 40 || (r.stop && r.stop.free < 7)), ok = [...moments.values()].filter((r) => r.stop).length > 2 && !cut.length;
  console.log(ok ? "ok       " : "NOT RIGHT", `${l} ${width}x${height}: whole in ${moments.size - cut.length} of ${moments.size} moments`, cut.length ? JSON.stringify(cut[0]).slice(0, 300) : ""); if (!ok) bad.push(`${l} ${width}`);
  if (folder) await page.screenshot({ path: `${folder}/sideways-${l}-${width}.png` }); await context.close();
}
await browser.close(); console.log(bad.length ? `\n${bad.length} not right:\n- ${bad.join("\n- ")}` : "\nall right"); process.exitCode = bad.length ? 1 : 0;
