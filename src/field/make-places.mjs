// Makes what the calm pages show: a still and a looping film for each place, day and night, into public/places.
//   node src/field/make-places.mjs            all of them
//   node src/field/make-places.mjs gym        one place
//   node src/field/make-places.mjs --stills   only the stills
//   node src/field/make-places.mjs lake --from=/tmp/films    sources found there are used first
// The lake needs --from: its first films show him standing still at night. Film it again with film-lake.mjs before remaking it.
// The filmed sources stay out of git, in .films/home. They already loop: the last frame leads into the first.
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, realpath, rm, stat, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const root = new URL("../../", import.meta.url).pathname;
const from = join(root, ".films/home"), to = join(root, "public/places");
const sharp = createRequire(await realpath(join(root, "node_modules/next/package.json")))("sharp");

/** Our name, the source's name, and the film's size in KB (none for a place that is only a still). */
const PLACES = [["lake", "squat2", 900], ["gym", "gym", 1000], ["thali", "food", 0], ["bank", "mind", 800], ["reeds", "health", 800], ["temple", "yoga", 1000]];
const STILL_KB = 60;
const newer = process.argv.find((a) => a.startsWith("--from="))?.slice(7);
const source = (file) => (newer && existsSync(join(newer, file)) ? join(newer, file) : join(from, file));
const onlyStills = process.argv.includes("--stills");

/** The best picture that fits. */
async function still(from, out) {
  let low = 15, high = 75, best = null;
  while (low <= high) {
    const quality = (low + high) >> 1;
    const picture = await sharp(from).resize(960, 960).avif({ quality, effort: 5 }).toBuffer();
    if (picture.length <= STILL_KB * 1024) { best = picture; low = quality + 1; } else high = quality - 1;
  }
  if (!best) throw new Error(`${out} can't be made small enough`);
  await writeFile(out, best);
  return best.length;
}

async function film(source, out, kb, temp) {
  const { stdout } = await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", source]);
  const bits = Math.floor((kb * 8 * 1000) / Number(stdout));
  // The sources use the older colour matrix at full range. Browsers disagree on that, so everything is written as plain bt709.
  const look = ["-vf", "scale=in_range=pc:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709,format=yuv420p", "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709"];
  const code = ["-c:v", "libx264", "-profile:v", "high", "-level", "4.0", "-preset", "veryslow", "-x264-params", "aq-mode=3:aq-strength=0.8:psy-rd=1.2,0.2:deblock=-1,-1:bframes=5:ref=4", "-b:v", String(bits), "-an", "-passlogfile", join(temp, "pass")];
  await run("ffmpeg", ["-v", "error", "-y", "-i", source, ...look, ...code, "-pass", "1", "-f", "null", "-"]);
  await run("ffmpeg", ["-v", "error", "-y", "-i", source, ...look, ...code, "-pass", "2", "-movflags", "+faststart", out]);
  return (await stat(out)).size;
}

async function make([name, scene, kb], light) {
  const temp = await mkdtemp(join(tmpdir(), "places-"));
  const day = light === "day" ? "day-" : "", out = join(to, `${name}-${light}`);
  let picture = source(`p-${day}${scene}.jpg`), size = 0;
  if (kb) {
    const video = source(`v-${day}${scene}.mp4`);
    if (!onlyStills) size = await film(video, `${out}.mp4`, kb, temp);
    // The still is the film's own first frame, so nothing jumps when the film takes over.
    picture = join(temp, "first.png");
    await run("ffmpeg", ["-v", "error", "-y", "-i", video, "-vf", "scale=in_color_matrix=bt601:in_range=pc:out_range=pc,format=rgb24", "-frames:v", "1", picture]);
  }
  const small = await still(picture, `${out}.avif`);
  await rm(temp, { recursive: true });
  console.log(`${name}-${light}  still ${(small / 1024).toFixed(0)} KB${size ? `  film ${(size / 1024).toFixed(0)} KB` : ""}`);
}

const wanted = process.argv.slice(2).filter((a) => !a.startsWith("--"));
if (!newer && (!wanted.length || wanted.includes("lake"))) throw new Error("The lake has newer films: run film-lake.mjs first, then give their folder with --from");
for (const place of PLACES.filter(([name]) => !wanted.length || wanted.includes(name))) await Promise.all([make(place, "night"), make(place, "day")]);
