// How long the first look and the first coached squat take on an ordinary connection, with nothing kept from before, and how much is fetched.
// Costs nothing: the coach's recorded lines come with the app.
//
//   node scripts/measure-load.mjs [http://127.0.0.1:3320]     against a built app
import { openBrowser } from "../tests/pictures.browser.mjs";

const url = process.argv[2] ?? "http://127.0.0.1:3320", MBPS = 20, browser = await openBrowser(), middle = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
for (const [name, size, phone, slow] of [["laptop", { width: 1440, height: 900 }, false, 1], ["phone, with a processor four times slower than this Mac's", { width: 390, height: 844 }, true, 4]]) {
  const rows = [];
  for (let n = 0; n < 5; n++) {
    const c = await browser.newContext({ viewport: size, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 3 : 2, serviceWorkers: "block", permissions: ["microphone"] }), p = await c.newPage(), cdp = await c.newCDPSession(p); let bytes = 0;
    await cdp.send("Network.enable"); await cdp.send("Network.setCacheDisabled", { cacheDisabled: false }); await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 60, downloadThroughput: (MBPS * 1e6) / 8, uploadThroughput: (5 * 1e6) / 8 }); await cdp.send("Emulation.setCPUThrottlingRate", { rate: slow });
    cdp.on("Network.loadingFinished", (e) => { bytes += e.encodedDataLength; });
    await p.addInitScript(() => { const start = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { if (this.buffer?.duration > 0.3) window.firstSound ??= performance.now(); return start.apply(this, a); }; navigator.mediaDevices.getUserMedia = async () => { const a = new AudioContext(), d = a.createMediaStreamDestination(), g = a.createGain(), o = a.createOscillator(); g.gain.value = 0.0001; o.connect(g).connect(d); o.start(); return d.stream; }; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.largest = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true }); });
    let t = Date.now(); await p.goto(url); const go = p.getByRole("link", { name: "Try one minute" }).first(); await go.waitFor(); await p.waitForFunction(() => { const a = [...document.querySelectorAll("a")].find((x) => x.textContent.includes("Try one minute")); return Object.keys(a).some((k) => k.startsWith("__react")); }); const usable = Date.now() - t, words = await p.evaluate(() => window.largest), firstBytes = bytes;
    t = Date.now(); await go.click(); await p.waitForURL("**/try"); await p.getByRole("button", { name: "None of these" }).waitFor(); const asked = Date.now() - t; await p.waitForTimeout(1500);
    t = Date.now(); await p.getByRole("button", { name: "None of these" }).click(); await p.waitForFunction(() => window.firstSound, null, { timeout: 30_000 }); const spoke = Date.now() - t, tillVoice = bytes; let last = -1; while (last !== bytes) { last = bytes; await p.waitForTimeout(1500); } const settled = Date.now() - t - 1500;
    const frames = await p.evaluate(() => new Promise((ok) => { let n = 0; const from = performance.now(), f = () => { n++; if (performance.now() - from > 4000) ok(Math.round(n / 4)); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
    rows.push({ words, usable, firstBytes, asked, spoke, tillVoice, settled, bytes, frames }); await c.close();
  }
  const m = (k) => middle(rows.map((r) => r[k])), s = (ms) => `${(ms / 1000).toFixed(1)} s`, mb = (b) => `${(b / 1e6).toFixed(1)} MB`;
  console.log(`${name}: first words ${s(m("words"))}, usable ${s(m("usable"))} (${mb(m("firstBytes"))}). The question after ${s(m("asked"))}, and after its answer the coach speaks in ${s(m("spoke"))} (${mb(m("tillVoice"))}). Everything, the part that hears included, is there after ${s(m("settled"))} (${mb(m("bytes"))}). ${m("frames")} pictures a second. Middle of ${rows.length}.`);
}
await browser.close();
