// Films the squat on the lake again from our own 3D sketch: the first night film caught him standing still, and the camera
// swung far enough to show the boat's sawn-off end.
//   node research/looks/serve.mjs                               the sketch, on port 3210
//   node src/field/film-lake.mjs /tmp/films
//   node src/field/make-places.mjs lake --from=/tmp/films       turns it into public/places
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { openBrowser } from "../../tests/pictures.browser.mjs";

const folder = process.argv[2];
if (!folder) throw new Error("say which folder to film into");
mkdirSync(folder, { recursive: true });
const RATE = 24, FRAMES = 120, START = 4;
const LIGHTS = [["v-squat2.mp4", 0], ["v-day-squat2.mp4", 1]];
/** The camera sways once and comes back to where it began, so the film loops. */
const camera = (part) => ({ yaw: -0.88 + 0.05 * Math.sin(part * 2 * Math.PI), pitch: 0.05 + 0.012 * Math.sin(part * 2 * Math.PI + 1), dist: 4.3, at: [-0.16, 0.7625, 0], cut: 1, auto: false });

async function shoot(page, file, hour) {
  // The sketch ignores a new squat while one is going, so wait until he stands still.
  await page.evaluate(([view, light]) => {
    window.play(3, { place: "lake", rise: 9, hour: light, ...view });
    while (window.field.S.going) window.play(0.1, { auto: false });
    window.play(4, { auto: false });
  }, [camera(0), hour]);
  const film = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-c:v", "mjpeg", "-r", String(RATE), "-i", "-", "-vf", "scale=960:960:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-crf", "17", join(folder, file)], { stdio: ["pipe", "inherit", "inherit"] });
  const done = new Promise((resolve) => film.on("close", resolve));
  for (let i = 0; i < FRAMES; i++) {
    const picture = await page.evaluate(([time, view]) => {
      window.play(time, view);
      return document.querySelector("canvas").toDataURL("image/jpeg", 0.95).slice(23);
    }, [1 / RATE, { ...camera(i / FRAMES), ...(i === START && { squat: 1 }) }]);
    if (!film.stdin.write(Buffer.from(picture, "base64"))) await new Promise((resolve) => film.stdin.once("drain", resolve));
  }
  film.stdin.end();
  await done;
}

const browser = await openBrowser();
await Promise.all(LIGHTS.map(async ([file, hour]) => {
  const page = await browser.newPage({ viewport: { width: 900, height: 900 }, deviceScaleFactor: 1.2 });
  await page.goto("http://127.0.0.1:3210/field.html");
  await page.waitForFunction(() => !!window.field);
  await page.evaluate(() => window.field.ready("lake"));
  await shoot(page, file, hour);
}));
await browser.close();
