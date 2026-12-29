// Films of our own drawn body, for trying the camera without a person: right ones, half ones, quick ones, the wrong movement, from the wrong side, and with the head cut off.
//   node tests/films.mjs http://127.0.0.1:3310 [movement,movement] [name of a film]     Needs `pnpm dev` (the page /parts/body) and ffmpeg.
// Each film is made once, in .sight/moves/<movement>/, with what the body finder saw in it beside it (15 pictures a second), so that the counter can be tried again without a browser. They stay on this computer.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, renameSync, statSync, writeFileSync } from "node:fs";
import { openBrowser } from "./pictures.browser.mjs";

export const FILMS_AT = new URL("../.sight/moves/", import.meta.url).pathname;
const WOMAN = { shape: "woman", height_cm: 162, build: 0.45, muscle: 0.6, curves: 0.5, skin: "brown", hair: "bun-black", wear: "clay" }, MAN = { shape: "man", height_cm: 174, build: 0.45, muscle: 0.65, curves: 0.5, skin: "brown", hair: "short-black", wear: "indigo" };
const SMALL = { ...WOMAN, height_cm: 149, build: 0.7, muscle: 0.35 }, LARGE = { ...MAN, height_cm: 186, build: 0.85, muscle: 0.5 };
/** Where the camera stands: 0 is in front of them, 90 is at their side. */
export const SEEN_FROM = {
  sit_to_stand: "side", goblet_squat: "side", sumo_squat: "front", split_squat: "side", reverse_lunge: "side", dumbbell_reverse_lunge: "side", side_lunge: "front", hip_hinge: "side", romanian_deadlift: "side",
  biceps_curl: "side", hammer_curl: "side", shoulder_press: "front", side_raise: "front", bent_over_row: "side", wall_push_up: "side", knee_push_up: "side", push_up: "side", high_knees: "side", jumping_jack: "front",
};
/** Ten good films for each movement: two sides, four bodies, day and night, quick and slow, turned a little, far away, and not going all the way. */
const good = (from, size) => {
  const side = from === "side", a = side ? 90 : 0, b = side ? -90 : 0;
  return {
    good_1: { reps: 6, who: WOMAN, round: a, place: "gym", light: "day" }, good_2: { reps: 5, who: MAN, round: b, place: "gym", light: "night" },
    good_3: { reps: 7, who: WOMAN, round: b, place: "lake", light: "day", quick: 1.25 }, good_4: { reps: 6, who: MAN, round: a, place: "lake", light: "night", quick: 0.8 },
    good_5: { reps: 8, who: WOMAN, round: a, place: "lake", light: "night", quick: 1.5 }, good_6: { reps: 4, who: MAN, round: b, place: "lake", light: "day", quick: 0.65 },
    good_7: { reps: 6, who: SMALL, round: a + 18, place: "gym", light: "day" }, good_8: { reps: 6, who: LARGE, round: b - 18, place: "gym", light: "night" },
    good_9: { reps: 6, who: SMALL, round: b + 10, place: "lake", light: "day", size }, good_10: { reps: 6, who: LARGE, round: a - 10, place: "gym", light: "day", way: 0.85 },
  };
};
/** What must not be counted, or not be put right. `reps` is what the body does. */
const wrong = (move, from) => {
  const a = from === "side" ? 90 : 0;
  return {
    half: { reps: 6, who: WOMAN, round: a, place: "gym", light: "day", way: 0.35 }, half_man: { reps: 6, who: MAN, round: -a, place: "gym", light: "night", way: 0.4 },
    fast: { reps: 8, who: WOMAN, round: a, place: "gym", light: "day", quick: 2.4 }, turned_away: { reps: 5, who: WOMAN, round: a ? 0 : 90, place: "gym", light: "day" },
    no_head: { reps: 5, who: MAN, round: a, place: "gym", light: "day", cut: true }, far: { reps: 6, who: SMALL, round: 10 - a, place: "lake", light: "day", size: FAR[move] ?? 0.4 },
    ...Object.fromEntries(FAULTS[move] ? Object.entries(FAULTS[move]).map(([id, how]) => [`fault_${id}`, { reps: 6, who: WOMAN, round: a, place: "gym", light: "day", ...how }]) : []),
  };
};
/** With the arms over the head the camera stands further back already. So small that the app has to ask them to come closer: a fifth of the picture from shoulder to ankle. */
const FAR = { jumping_jack: 0.6, /* bent over, they fill more of it */ bent_over_row: 0.28 };
/** The mistakes that can be seen from that side, as their cards show them. */
const FAULTS = { sit_to_stand: { dropping_down: { seconds: { sit_down: 0.6 } } }, reverse_lunge: { chest_falls: { mistake: "chest_falls" } }, biceps_curl: { elbows_forward: { mistake: "elbows_forward" }, swinging: { mistake: "swinging" } }, shoulder_press: {}, jumping_jack: { arms_half: { mistake: "arms_half" } },
  sumo_squat: { knees_cave: { mistake: "knees_cave" } }, split_squat: { chest_falls: { mistake: "chest_falls" } }, dumbbell_reverse_lunge: { chest_falls: { mistake: "chest_falls" } }, hammer_curl: { elbows_forward: { mistake: "elbows_forward" }, swinging: { mistake: "swinging" } },
  // All of this mistake is a squat, and that isn't counted here. Most of it is what somebody does who hasn't understood the hinge yet.
  ...Object.fromEntries(["hip_hinge", "romanian_deadlift"].map((m) => [m, { squatting: { mistake: "squatting", part: 0.7 } }])),
  side_raise: { too_high: { mistake: "too_high" } }, push_up: { hips_sag: { sags: "hips_sag" } }, bent_over_row: { stands_up: { mistake: "stands_up" } }, high_knees: { leans_back: { mistake: "leans_back" } },
};
/** Others that are filmed from both sides, so that every counter can be shown what it isn't there for. */
const OTHERS = ["squat", "arm_circles", "calf_raise", "front_raise"];
export const filmsOf = (move) => SEEN_FROM[move] ? { ...good(SEEN_FROM[move], FAR[move] > 0.4 ? 0.82 : 0.6), ...wrong(move, SEEN_FROM[move]) } : Object.fromEntries([["side", 90], ["front", 0]].map(([n, round]) => [n, { reps: 5, who: n === "side" ? MAN : WOMAN, round, place: "gym", light: "day" }]));
export const MOVES = Object.keys(SEEN_FROM), ALL = [...MOVES, ...OTHERS];

if (import.meta.url === `file://${process.argv[1]}`) {
  const [url = "http://127.0.0.1:3310", only, one] = process.argv.slice(2), missing = [];
  for (const move of only ? only.split(",") : ALL) for (const [name, film] of Object.entries(filmsOf(move))) if ((!one || name === one) && !existsSync(`${FILMS_AT}${move}/${name}.json`)) missing.push([move, name, film]);
  // The same film of every movement before the next one, so that what doesn't work shows early.
  const order = [...new Set(MOVES.flatMap((m) => Object.keys(filmsOf(m))))]; missing.sort((a, b) => order.indexOf(a[1]) - order.indexOf(b[1]));
  console.log(`${missing.length} films to make`); if (!missing.length) process.exit(0);
  const b = await openBrowser(), p = await b.newPage({ viewport: { width: 1100, height: 1100 } }); p.on("pageerror", (e) => console.log("the page broke", e.message));
  if ((await p.goto(`${url}/parts/body`)).status() !== 200) { console.error("Only a development server can make them."); process.exit(1); }
  await p.waitForFunction(() => window.bench?.stage?.player, null, { timeout: 90_000 });
  await p.evaluate(async () => {
    window.bench.stage.live.fresh = () => false;
    // The finder's engine only starts in a worker, as in the app.
    const code = `let f = null, files = null, lib = null; self.importScripts = () => { throw new TypeError("Ask for it as a module."); };
      onmessage = async ({ data: { id, home, fresh, picture, at } }) => { try {
        if (home) { lib = await import(home + "/sight/vision_bundle.mjs"); files = await lib.FilesetResolver.forVisionTasks(home + "/sight", true); self.home = home; }
        if (fresh) { f?.close(); f = await lib.PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: self.home + "/sight/pose_landmarker_lite.task", delegate: "GPU" }, runningMode: "VIDEO", numPoses: 1 }); }
        let r = null; if (picture) { const x = f.detectForVideo(picture, at); picture.close(); r = x.landmarks[0] ? { a: x.landmarks[0], w: x.worldLandmarks[0] } : null; } postMessage({ id, r }); } catch (e) { postMessage({ id, wrong: String(e) }); } };`;
    const at = URL.createObjectURL(new Blob([code], { type: "text/javascript" })), waits = new Map(); let w = null, id = 0;
    window.finder = (what, give = []) => new Promise((ok, no) => { waits.set(++id, [ok, no]); w.postMessage({ id, ...what }, give); });
    // Its engine can only be started once in each worker, and it keeps what it saw last, so each film has one of its own.
    window.another = () => { w?.terminate(); w = new Worker(at, { type: "module" }); w.onmessage = ({ data }) => { const [ok, no] = waits.get(data.id); waits.delete(data.id); if (data.wrong) no(new Error(data.wrong)); else ok(data.r); }; return window.finder({ home: location.origin, fresh: true }); };
    const c = (window.sheet = document.createElement("canvas")); c.width = c.height = 640; window.pen = c.getContext("2d");
  });
  /** Several of these can run at once. A film that another one is making, or has made since, is left to it. */
  const taken = (at) => { if (existsSync(`${at}.json`)) return true; try { return Date.now() - statSync(`${at}.part.mp4`).mtimeMs < 180_000; } catch { return false; } };
  for (const [move, name, film] of missing) {
    if (taken(`${FILMS_AT}${move}/${name}`)) continue;
    mkdirSync(`${FILMS_AT}${move}`, { recursive: true }); writeFileSync(`${FILMS_AT}${move}/${name}.part.mp4`, "");
    await p.evaluate(async ({ move, film }) => {
      const { stage, cards } = window.bench, card = structuredClone(cards.find((c) => c.id === move)), base = card.moments[0].pose, { way = 1, seconds = {}, mistake, sags, part = 1 } = film;
      // Not all the way: every joint stops at the same share of its own path.
      if (way !== 1) for (const m of card.moments.slice(1)) for (const k of new Set([...Object.keys(m.pose), ...Object.keys(base)])) { const from = base[k] ?? base[k.replace(/_[lr]$/, "")] ?? 0, to = m.pose[k] ?? m.pose[k.replace(/_[lr]$/, "")] ?? 0; m.pose[k] = Math.round((from + (to - from) * way) * 10) / 10; }
      for (const m of card.moments) if (seconds[m.id]) m.seconds = seconds[m.id];
      const bad = card.mistakes.find((x) => x.id === mistake); if (bad) { const at = card.moments.find((m) => m.id === bad.moment); for (const m of card.moments) if (m === at || JSON.stringify(m.pose) === JSON.stringify(at.pose) || (m.id === "top" && at.id === "curl")) { const was = { ...m.pose }; for (const [k, v] of Object.entries(bad.pose)) { const own = was[k] ?? was[k.replace(/_[lr]$/, "")] ?? 0; m.pose[k] = own + (v - own) * part; } } }
      // Held all the way: the back and the hips of the mistake, at every moment.
      const low = card.mistakes.find((x) => x.id === sags); if (low) { const own = { ...card.moments.find((m) => m.id === low.moment).pose }; for (const m of card.moments) { m.pose = { ...m.pose }; for (const [k, v] of Object.entries(low.pose)) if (/back|chest|root|hip/.test(k)) m.pose[k] = (m.pose[k] ?? 0) + v - (own[k] ?? 0); } }
      for (const m of card.moments) delete m.range;
      await stage.wear(film.who); stage.lighting(film.place, film.light, true); await stage.soon(film.place).catch(() => {});
      stage.play(card, { reps: film.reps }); const pl = stage.player; pl.view = "front"; stage.drag = (film.round * Math.PI) / 180; pl.start(); stage.U.uRise.value = 9; stage.stale = true;
      const quick = film.quick ?? 1, step = pl.step.bind(pl); pl.step = () => {}; let n = 0, waits = 45; pl.wait = () => waits > 0;
      await window.another(); const look = async (at) => { const picture = await createImageBitmap(window.sheet); return window.finder({ picture, at }, [picture]); }, J = [0, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32], pen = window.pen; let cutAt = 0;
      const paint = (cut) => { pen.fillStyle = "#1a2229"; pen.fillRect(0, 0, 640, 640); const s = film.size ?? 1; if (cut) pen.drawImage(stage.canvas, 0, (cut * stage.canvas.height) / 640, stage.canvas.width, stage.canvas.height * (1 - cut / 640), 0, 0, 640, 640 - cut); else pen.drawImage(stage.canvas, 320 - 320 * s, 610 - 610 * s, 640 * s, 640 * s); };
      window.shoot = async (many) => {
        const shots = [], seen = [];
        for (let i = 0; i < many; i++, n++) {
          step((1000 / 30) * quick); if (pl.i === 0 && pl.t >= pl.list[0].seconds) waits--; stage.draw(1 / 30);
          paint(cutAt); if (film.cut && !cutAt) { const f = await look(1 + n * 33.333); if (f && n > 8) cutAt = Math.max(1, Math.round(f.a[0].y * 640)); }
          shots.push(window.sheet.toDataURL("image/jpeg", 0.88).slice(23));
          if (n % 2 === 0) { const f = await look(2 + n * 33.334), r = (x, k) => Math.round(x * k) / k; seen.push([Math.round(n * 33.334), ...(f ? J.map((j) => { const a = f.a[j], w = f.w[j]; return [r(a.x, 1e4), r(a.y, 1e4), r(a.z, 1e3), r(a.visibility, 100), r(w.x, 1e3), r(w.y, 1e3), r(w.z, 1e3)]; }) : [])]); }
        }
        return { shots, seen, done: pl.phase === "done" };
      };
      for (let i = 0; i < 6; i++) stage.draw(0.05);
    }, { move, film });
    const at = `${FILMS_AT}${move}/${name}`, ff = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-framerate", "30", "-c:v", "mjpeg", "-i", "-", "-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-crf", "24", "-movflags", "+faststart", `${at}.part.mp4`], { stdio: ["pipe", "inherit", "inherit"] }), seen = [];
    for (let after = 0, n = 0; after < 3 && n < 400; n++) { const s = await p.evaluate(() => window.shoot(15)); for (const x of s.shots) ff.stdin.write(Buffer.from(x, "base64")); seen.push(...s.seen); if (s.done) after++; }
    ff.stdin.end(); await new Promise((ok) => ff.on("close", ok));
    // Whoever changes the app's code while this runs makes the page load again, and from then on the films are empty.
    if (name.startsWith("good") && seen.filter((x) => x.length === 1).length > seen.length / 10) { console.error(`${move}/${name} has nobody in it. Run this again: it goes on where it stopped.`); await b.close(); process.exit(1); }
    renameSync(`${at}.part.mp4`, `${at}.mp4`); writeFileSync(`${at}.json`, JSON.stringify({ move, name, reps: film.reps, joints: [0, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32], seen }));
    console.log(`${new Date().toTimeString().slice(0, 8)} made ${move}/${name}, ${(seen.at(-1)[0] / 1000).toFixed(0)} s`);
  }
  await b.close();
}
