// Makes the places the live body stands in: a still and a short film that loops, day and night, into public/stage.
// The sources are our own drawings, filmed with nobody in them, and stay out of git (research/looks/empty).
//   node tools/stage-places.mjs [name]
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = new URL("../", import.meta.url).pathname, from = join(root, "research/looks/empty"), to = join(root, "public/stage");
const sharp = createRequire(realpathSync(join(root, "node_modules/next/package.json")))("sharp");
const run = (...args) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args]);
const FILM_KB = { lake: 1300, gym: 700, temple: 900 }, LONG = 5.5, FADE = 0.8;

for (const file of readdirSync(from).filter((f) => f.startsWith("v-") && f.includes(process.argv[2] ?? ""))) {
  const name = file.slice(2, -4), source = join(from, file), temp = mkdtempSync(join(tmpdir(), "stage-")), loop = join(temp, "loop.mkv"), first = join(temp, "first.png");
  // The end fades into the beginning, so water never jumps. It is kept as plain colours in between: a second guess at the old marks washes it out.
  run("-i", source, "-filter_complex", `[0]scale=in_range=pc:in_color_matrix=bt601,format=gbrp,split[a][b];[a]trim=start=${FADE},setpts=PTS-STARTPTS[rest];[b]trim=end=${FADE},setpts=PTS-STARTPTS[head];[rest][head]xfade=transition=fade:duration=${FADE - 0.05}:offset=${LONG - 2 * FADE}`, "-c:v", "ffv1", loop);
  const bits = Math.floor((FILM_KB[name.split("-")[0]] * 8000) / (LONG - FADE));
  // Browsers disagree about older colour marks, so everything is written as plain bt709.
  const look = ["-vf", "scale=out_range=tv:out_color_matrix=bt709,format=yuv420p", "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709"];
  const code = ["-c:v", "libx264", "-profile:v", "high", "-preset", "slow", "-x264-params", "aq-mode=3:deblock=-1,-1", "-b:v", String(bits), "-an", "-passlogfile", join(temp, "pass")];
  run("-i", loop, ...look, ...code, "-pass", "1", "-f", "null", "-");
  run("-i", loop, ...look, ...code, "-pass", "2", "-movflags", "+faststart", join(to, `${name}.mp4`));
  run("-i", loop, "-pix_fmt", "rgb24", "-frames:v", "1", first);
  const still = await sharp(first).avif({ quality: 52, effort: 5 }).toBuffer();
  writeFileSync(join(to, `${name}.avif`), still);
  rmSync(temp, { recursive: true });
  console.log(name, `still ${Math.round(still.length / 1024)} KB, film ${Math.round(statSync(join(to, `${name}.mp4`)).size / 1024)} KB`);
}
