// Films the live body for the first page: it squats, is asked "which knee?", stops, turns to the front with that knee lit, and goes on.
// It is drawn by the same code as in a lesson, one picture at a time, so nothing in it is made up. The end fades into the beginning.
//   node tools/film-turn.mjs <address of a running app> [night|day] [folder: only pictures, to look at]
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openBrowser } from "../tests/pictures.browser.mjs";

const [url = "http://127.0.0.1:3310", only, look] = process.argv.slice(2), root = new URL("../", import.meta.url).pathname;
const sharp = createRequire(realpathSync(join(root, "node_modules/next/package.json")))("sharp"), run = (...a) => execFileSync("ffmpeg", ["-v", "error", "-y", ...a]);
const RATE = 24, FADE = 0.6, LONG = 7.1;
/** What is asked of the body, and when, in seconds. It begins on the way down, a fifth of it done, and ends there again. */
const ASKS = [[1.7, { do: "show", moment: "bottom", light: "right:knees", view: "front" }], [3.5, { do: "show_mistake", id: "knees_cave" }], [5.9, "on"]];

const browser = await openBrowser();
for (const light of ["night", "day"].filter((l) => !only || only === l)) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } }); await page.goto(`${url}/parts/body`); if (look) page.on("console", (m) => console.log(m.text()));
  await page.waitForFunction(() => window.bench && window.bench.stage.figure && window.bench.stage.player, null, { timeout: 60_000 });
  await page.waitForTimeout(800); await page.getByRole("button", { name: "gym", exact: true }).click(); if (light === "day") await page.getByRole("button", { name: "day", exact: true }).click(); await page.waitForTimeout(800);
  await page.evaluate(async (light) => {
    const { stage, cards } = window.bench; cancelAnimationFrame(stage.raf); stage.tick = () => {}; stage.live.fresh = () => false; stage.judge = () => {};
    stage.lighting("gym", light, true); await stage.soon("gym"); stage.play(cards.find((c) => c.id === "squat"), { reps: 99 }); stage.player.start(); stage.U.uRise.value = 9; stage.room(1); for (let i = 0; i < 900 && !(stage.now().moment === "go_down" && stage.now().through >= 0.2); i++) stage.player.step(16); stage.settle();
    window.ask = (o) => { if (o === "on") { stage.obey({ do: "carry_on" }); stage.player.look("three_quarter"); } else if (o) stage.obey(o); };
  }, light);
  await page.waitForTimeout(1200);
  const temp = look ?? mkdtempSync(join(tmpdir(), "turn-")); mkdirSync(temp, { recursive: true }); let next = 0;
  for (let i = 0; i < LONG * RATE; i++) {
    const at = i / RATE, order = next < ASKS.length && at >= ASKS[next][0] ? ASKS[next++][1] : null;
    if (look && i % 12) { await page.evaluate(([order, rate]) => { const { stage } = window.bench; window.ask(order); stage.player.step(1000 / rate); stage.draw(1 / rate); }, [order, RATE]); continue; }
    const png = await page.evaluate(async ([order, rate]) => { const { stage } = window.bench; window.ask(order); stage.player.step(1000 / rate); stage.draw(1 / rate); const n = stage.now(); console.log(n.moment, n.through.toFixed(2), n.rep, n.view); const b = await new Promise((r) => stage.canvas.toBlob(r, "image/png")), a = new Uint8Array(await b.arrayBuffer()); let s = ""; for (let k = 0; k < a.length; k += 32768) s += String.fromCharCode(...a.subarray(k, k + 32768)); return btoa(s); }, [order, RATE]);
    writeFileSync(join(temp, `${String(i).padStart(4, "0")}.png`), Buffer.from(png, "base64"));
  }
  await page.close(); if (look) continue;
  const loop = join(temp, "loop.mkv"), first = join(temp, "first.png"), to = join(root, "public/places");
  run("-framerate", String(RATE), "-i", join(temp, "%04d.png"), "-filter_complex", `[0]scale=960:960:flags=lanczos,format=gbrp,split[a][b];[a]trim=start=${FADE},setpts=PTS-STARTPTS[rest];[b]trim=end=${FADE},setpts=PTS-STARTPTS[head];[rest][head]xfade=transition=fade:duration=${FADE}:offset=${LONG - 2 * FADE}`, "-c:v", "ffv1", loop);
  const bits = Math.floor((900 * 8000) / (LONG - FADE)), colours = ["-vf", "scale=out_range=tv:out_color_matrix=bt709,format=yuv420p", "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709"], code = ["-c:v", "libx264", "-profile:v", "high", "-preset", "slow", "-x264-params", "aq-mode=3:deblock=-1,-1", "-b:v", String(bits), "-an", "-passlogfile", join(temp, "pass")];
  run("-i", loop, ...colours, ...code, "-pass", "1", "-f", "null", "-"); run("-i", loop, ...colours, ...code, "-pass", "2", "-movflags", "+faststart", join(to, `turn-${light}.mp4`));
  run("-ss", "2.4", "-i", loop, "-pix_fmt", "rgb24", "-frames:v", "1", first); let q = 52, still; do still = await sharp(first).avif({ quality: q, effort: 5 }).toBuffer(); while (still.length > 60 * 1024 && (q -= 4) > 16); writeFileSync(join(to, `turn-${light}.avif`), still);
  rmSync(temp, { recursive: true }); console.log(light, `still ${Math.round(still.length / 1024)} KB, film ${Math.round(statSync(join(to, `turn-${light}.mp4`)).size / 1024)} KB`);
}
await browser.close();
