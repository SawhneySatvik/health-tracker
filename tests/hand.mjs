// The hand on the body: it turns with a soft stop, comes closer and goes back, and one repetition can be gone through by hand. Nothing of that may count, and none of it is there while a set is counted or a list of warning signs is open.
//   node tests/hand.mjs [http://127.0.0.1:3310] [folder for pictures]      NEXT_PUBLIC_TAAL_BODY has to be on. The two fingers are sent by the browser's own test tool, not by a real phone.
import { mkdirSync, readFileSync } from "node:fs";
import { openBrowser, settle, windowFor, startTapping } from "./pictures.browser.mjs";

const [url = "http://127.0.0.1:3310", folder] = process.argv.slice(2), bad = [], W = JSON.parse(readFileSync(new URL("../content/words/new/body.json", import.meta.url))), LANGUAGES = Object.keys(W["body.front"]);
if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) { console.error("It only runs against this Mac."); process.exit(1); }
if (folder) mkdirSync(folder, { recursive: true });
const is = (what, ok, more = "") => { console.log(ok ? "ok       " : "NOT RIGHT", what, ok ? "" : JSON.stringify(more).slice(0, 400)); if (!ok) bad.push(what); return ok; };
const browser = await openBrowser(), state = await settle(browser, url);

async function person({ size = [1440, 900], phone = false, language = "en", calm = false } = {}) {
  const context = await windowFor(browser, url, { storageState: state, viewport: { width: size[0], height: size[1] }, hasTouch: phone, isMobile: phone, colorScheme: "dark", reducedMotion: calm ? "reduce" : "no-preference" }), page = await context.newPage(), broke = [];
  await context.addInitScript((l) => { localStorage.setItem("taal.language", l); addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = "nextjs-portal{display:none}"; document.head.append(s); }); }, language);
  page.setDefaultTimeout(30_000); page.on("pageerror", (e) => broke.push(e.message));
  /** The live body of the page, found through the layer that lies over it. */
  const body = (does, arg) => page.evaluate(([does, arg]) => { const el = document.querySelector("[role=application]"); if (!el) return null; let f = el[Object.keys(el).find((k) => k.startsWith("__reactFiber$"))]; while (f && !f.memoizedProps?.stage) f = f.return; const s = f?.memoizedProps.stage.current; return s ? new Function("s", "arg", `return (${does})`)(s, arg) : null; }, [does, arg]);
  const look = () => body("({ yaw: s.yaw, drag: s.drag, near: s.near, facing: s.facing, free: s.free, rolls: s.rolls, along: s.along, moment: s.now().moment, rep: s.player?.frame.rep, set: s.player?.frame.set, phase: s.player?.frame.phase })");
  return { context, page, broke, body, look, slider: page.locator("input[type=range]").filter({ visible: true }), say: (k) => W[k][language], open: async (id) => { await page.goto(`${url}/move`); const row = page.locator(`li[data-id=${id}] > button`); for (let i = 0; i < 40 && (await row.getAttribute("aria-expanded")) !== "true"; i++) { await row.click(); await page.waitForTimeout(500); } await page.waitForFunction(() => { const r = document.querySelector("input[type=range]"); return r && !r.disabled; }); await page.waitForTimeout(1500); is(`the body shows the row that is open: ${id}`, (await body("s.plays")) === id, await body("s.plays")); }, shot: async (n) => { if (folder) await page.screenshot({ path: `${folder}/${n}.png` }); } };
}
const wait = (page, ms) => page.waitForTimeout(ms);
/** Writes down everything the player tells: each moment, repetition and set. Those who listen already still hear it. */
const HEAR = "(() => { const heard = window.heard = [], p = s.player, was = p.tell; p.tell = (t) => { heard.push(t.tick); was(t); }; return true; })()";

try {
  // ---- with a mouse, at the library
  const p = await person(), { page } = p; await p.open("squat"); const mid = [1130, 430];
  // A hand that rests before it lets go leaves the body where it is, and so does a busy computer that takes long to look: then it is dragged again.
  let before, held; for (let n = 0; n < 6; n++) { before = await p.look(); await page.mouse.move(...mid); await page.mouse.down(); for (let i = 1; i <= 8; i++) { await page.mouse.move(mid[0] + i * 14, mid[1]); await wait(page, 16); } const t = Date.now(); held = await p.look(); const quick = Date.now() - t < 50; await page.mouse.up(); if (quick) break; await wait(page, 1500); await page.mouse.dblclick(...mid); await wait(page, 1500); }
  const turns = []; for (let i = 0; i < 14; i++) { await wait(page, 120); turns.push((await p.look()).yaw); }
  is("dragging turns the body", held.drag - before.drag > 0.9, [before, held]); is("it goes on a little after the hand has left", turns.at(-1) - held.yaw > 0.03, [held.yaw, turns]); is("and stops by itself", Math.abs(turns.at(-1) - turns.at(-3)) < 0.002 && turns.at(-1) - held.yaw < 0.8, [held.yaw, turns]);
  is("each step after that is no longer than the one before", turns.every((v, i) => i < 2 || v - turns[i - 1] <= turns[i - 1] - turns[i - 2] + 0.03), turns);
  await page.mouse.dblclick(...mid); await wait(page, 1500); is("a double click puts it back", Math.abs((await p.look()).drag) < 0.01, await p.look());

  const list = () => page.evaluate(() => [...document.querySelectorAll("main *")].map((e) => e.scrollTop).reduce((a, b) => a + b, 0) + document.scrollingElement.scrollTop), top = await list();
  await page.mouse.wheel(0, 160); await wait(page, 500); is("a plain wheel over the body still moves the list", (await list()) !== top && (await p.look()).near === 1, [top, await list(), await p.look()]);
  await page.keyboard.down("Control"); for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, -30); await wait(page, 60); } await wait(page, 900); const near = (await p.look()).near; for (let i = 0; i < 30; i++) await page.mouse.wheel(0, -60); await wait(page, 1200); const nearest = (await p.look()).near; await p.shot("near");
  is("with ctrl it comes closer, and not the page", near > 1.3 && (await page.evaluate(() => visualViewport.scale)) === 1, near); is("and never closer than it may", nearest > 2.5 && nearest <= 2.61, nearest); for (let i = 0; i < 40; i++) await page.mouse.wheel(0, 60); await page.keyboard.up("Control"); await wait(page, 1200); is("and back to the whole picture", (await p.look()).near === 1, await p.look());

  const from = page.getByRole("group", { name: p.say("body.from") }).getByRole("button"); for (const v of ["back", "side", "front"]) { const one = from.filter({ hasText: p.say(`body.${v}`) }); await one.click(); await wait(page, 1600); is(`${v}: the body shows it, and the button says so`, (await p.look()).facing === v && (await one.getAttribute("aria-pressed")) === "true", await p.look()); }

  // ---- by keyboard only
  const hands = page.locator("[role=application]"); await hands.focus(); is("the body can be reached with the keyboard", await hands.evaluate((e) => e === document.activeElement && e.tabIndex === 0));
  const k0 = await p.look(); for (const k of ["ArrowRight", "ArrowRight", "+", "+"]) await page.keyboard.press(k); await wait(page, 1200); const k1 = await p.look(); await page.keyboard.press("-"); await wait(page, 900); const k2 = await p.look(); await page.keyboard.press("0"); await wait(page, 1500); const k3 = await p.look();
  is("arrows turn it", k1.drag - k0.drag > 0.4, [k0, k1]); is("plus and minus", k1.near > 1.4 && k2.near < k1.near && k2.near > 1, [k1, k2]); is("0 puts it back", k3.near === 1 && Math.abs(k3.drag) < 0.01, k3);

  // ---- one repetition by hand
  await p.body(HEAR); const was = await p.look(), seen = []; await p.slider.focus();
  await p.slider.fill("30"); await wait(page, 900); for (let i = 0; i <= 20; i++) { await p.slider.fill(String(i * 50)); await wait(page, 60); const n = await p.look(); if (seen.at(-1) !== n.moment) seen.push(n.moment); }
  const moments = (await p.body("s.card.moments.map((m) => m.id)")).filter((m) => m !== "set_up"); is("the slider goes through every moment of one repetition, in order", JSON.stringify(seen) === JSON.stringify(moments), [seen, moments]);
  await p.slider.fill("400"); await wait(page, 2500); const stays = await p.look(); await page.keyboard.press("ArrowRight"); await wait(page, 300); const nudged = await p.look();
  is("letting go keeps it there", Math.abs(stays.along - 0.4) < 0.02 && !stays.rolls, stays); is("an arrow key moves it on", nudged.along > stays.along && nudged.along < stays.along + 0.05, [stays, nudged]);
  is("nothing was counted, and nobody was told", nudged.rep === was.rep && nudged.set === was.set && (await page.evaluate(() => window.heard.length)) === 0, [was, nudged, await page.evaluate(() => window.heard)]);
  is("the slider says in words where it is", ((await p.slider.getAttribute("aria-valuetext")) ?? "").length > 3, await p.slider.getAttribute("aria-valuetext"));
  is("the signs are on the body while a moment is looked at", (await p.body("[...s.signs.seen].sort().join()")) === "floor,way,working", await p.body("[...s.signs.seen]"));
  await page.getByRole("button", { name: p.say("body.play"), exact: true }).click(); await wait(page, 700); is("Play lets it go on", (await p.look()).rolls, await p.look());
  is("nothing broke", p.broke.length === 0, p.broke); await p.context.close();

  // ---- with fingers, on a phone
  const f = await person({ size: [390, 844], phone: true }), cdp = await f.context.newCDPSession(f.page); await f.open("squat");
  const touch = (type, ...points) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  const t0 = await f.look(); await touch("touchStart", [150, 170]); for (let i = 1; i <= 8; i++) { await touch("touchMove", [150 + i * 10, 170]); await wait(f.page, 16); } await touch("touchEnd"); await wait(f.page, 1500); const t1 = await f.look(); is("one finger turns it", t1.drag - t0.drag > 0.6, [t0, t1]);
  await touch("touchStart", [170, 170], [220, 170]); for (let i = 1; i <= 10; i++) { await touch("touchMove", [170 - i * 8, 170], [220 + i * 8, 170]); await wait(f.page, 16); } const pinched = await wait(f.page, 700).then(f.look); await touch("touchEnd"); await f.shot("pinch");
  is("two fingers bring it closer", pinched.near > 1.6 && pinched.near <= 2.61, pinched); is("and the page keeps its size", (await f.page.evaluate(() => visualViewport.scale)) === 1);
  for (let i = 0; i < 2; i++) { await touch("touchStart", [195, 170]); await wait(f.page, 40); await touch("touchEnd"); await wait(f.page, 90); } await wait(f.page, 1600); const t2 = await f.look(); is("a double tap puts it back", t2.near === 1 && Math.abs(t2.drag) < 0.01, t2);
  const line = await f.slider.boundingBox(), sit = async () => { await f.slider.fill("300"); await wait(f.page, 500); return (await f.look()).along; }, sat = await sit();
  for (const by of [-1, 1]) { const x = line.x + line.width * 0.8, y = line.y + 22; await touch("touchStart", [x, y]); for (let i = 1; i <= 8; i++) { await touch("touchMove", [x + (i % 2), y + by * i * 14]); await wait(f.page, 16); } await touch("touchEnd"); await wait(f.page, 500); is(`a swipe ${by < 0 ? "up" : "down"} that begins on the slider only scrolls`, Math.abs((await f.look()).along - sat) < 0.01, [sat, await f.look()]); }
  await f.open("squat"); await f.page.locator("li[data-id=squat]").scrollIntoViewIfNeeded(); await wait(f.page, 700); const at = await f.slider.boundingBox(); await touch("touchStart", [at.x + 20, at.y + 22]); for (let i = 1; i <= 10; i++) { await touch("touchMove", [at.x + 20 + i * 8, at.y + 24]); await wait(f.page, 16); } await touch("touchEnd"); await wait(f.page, 300); const slid = (await f.look()).along; is("a finger that goes along it moves the body", slid > 0.25 && slid < 0.95, slid);
  await touch("touchStart", [at.x + at.width * 0.2, at.y + 22]); await wait(f.page, 50); await touch("touchEnd"); await wait(f.page, 300); is("and a tap goes to its spot", Math.abs((await f.look()).along - 0.18) < 0.05, await f.look());

  // ---- all of the body, and the right line
  const WHOLE = "(() => { const V = s.U.uView.value.elements, c = Math.cos(s.yaw), n = Math.sin(s.yaw), out = {}; for (const b of ['head', 'hand_l', 'hand_r', 'foot_l', 'foot_r', 'ball_l', 'ball_r']) { const a = s.shown[b].at, x = c * a[0] + n * a[2], y = a[1], z = c * a[2] - n * a[0], w = V[3] * x + V[7] * y + V[11] * z + V[15]; out[b] = [(V[0] * x + V[4] * y + V[8] * z + V[12]) / w * 0.5 + 0.5, (0.5 - (V[1] * x + V[5] * y + V[9] * z + V[13]) / w * 0.5) / s.seen]; } return out; })()";
  for (const id of ["mountain", "surya_namaskar", "calf_raise", "tree", "knee_drive_step_up", "side_raise", "shoulder_press", "triangle", "thruster", "warrior_two", "jumping_jack", "push_up"]) {
    await f.open(id); const cut = []; for (const u of ["100", "450", "800"]) { await f.slider.fill(u); await wait(f.page, 1500); for (const [b, [x, y]] of Object.entries(await f.body(WHOLE))) if (x < 0.02 || x > 0.98 || y < (b === "head" ? 0.12 : 0.02) || y > 1.02) cut.push([u, b, +x.toFixed(2), +y.toFixed(2)]); }
    is(`${id}: from the hands to the feet it stands in the part that can be seen`, cut.length === 0, cut);
  }
  const line_ = async (id) => { await f.open(id); await f.slider.fill("300"); await wait(f.page, 1300); return f.body("Math.max(...[...s.signs.ways.entries()].filter(([k]) => k === s.signs.wayOf).flatMap(([, w]) => w.bones.map((b) => { const a = b === 'top' ? s.shown.head.at : s.shown[b].at, one = w.spots[b]; return Math.min(...one.map((p) => Math.hypot(p[0] - a[0], p[1] - a[1], p[2] - a[2]))); })))"); };
  for (const [one, two] of [["wall_push_up", "push_up"], ["side_raise", "shoulder_press"]]) { await line_(one); const far = await line_(two); is(`the line of ${two} is its own, also after ${one}`, far < 0.35, far); }
  is("nothing broke on the phone", f.broke.length === 0, f.broke); await f.context.close();

  // ---- the graphics card drops the picture, and gives it back
  const g = await person(); await g.open("squat"); await g.body("(() => { window.lost = s.renderer.getContext().getExtension('WEBGL_lose_context'); window.lost.loseContext(); return true; })()"); await wait(g.page, 1500);
  const shows = () => g.page.evaluate(() => { const el = document.querySelector("[role=application]"); let f = el[Object.keys(el).find((k) => k.startsWith("__reactFiber$"))]; while (f && !f.memoizedProps?.stage) f = f.return; return f.memoizedProps.stage.current.lost; });
  await g.shot("lost"); is("it knows that its picture is lost", (await shows()) === true); await g.page.evaluate(() => window.lost.restoreContext()); await wait(g.page, 2500); await g.shot("back"); is("and that it is back", (await shows()) === false); is("nothing broke when it was lost", g.broke.length === 0, g.broke); await g.context.close();

  // ---- with less movement asked for
  const c = await person({ calm: true }); await c.open("squat"); await c.page.mouse.move(...mid); await c.page.mouse.down(); for (let i = 1; i <= 6; i++) { await c.page.mouse.move(mid[0] + i * 14, mid[1]); await wait(c.page, 16); } await c.page.mouse.up(); const c0 = (await c.look()).drag; await wait(c.page, 600); is("with less movement it stops where the hand left it", Math.abs((await c.look()).drag - c0) < 0.002, [c0, await c.look()]); await c.context.close();

  // ---- a lesson: counted, waiting, and the warning signs
  const l = await person(); await l.page.goto(`${url}/move/now?do=squat`); await l.page.waitForFunction(() => { const r = document.querySelector("input[type=range]"); return r && !r.disabled; }); is("before the lesson starts there is the bar", (await l.slider.count()) === 1);
  await startTapping(l.page); await l.page.getByRole("button", { name: "Let me start", exact: true }).click(); await l.page.getByText("of 8", { exact: true }).waitFor({ timeout: 90_000 }); await l.page.waitForFunction(() => { const el = document.querySelector("[role=application]"); let f = el[Object.keys(el).find((k) => k.startsWith("__reactFiber$"))]; while (f && !f.memoizedProps?.stage) f = f.return; return f?.memoizedProps.stage.current?.player?.frame.rep >= 2; }, null, { timeout: 90_000 }); const s0 = await l.look(); is("while a set is counted there is no slider, and it can't be asked for", (await l.slider.count()) === 0 && !s0.free && (await l.body("s.scrub(0.5)")) === false && (await l.body("s.roll()")) === false, s0);
  await l.page.mouse.move(...mid); await l.page.keyboard.down("Control"); for (let i = 0; i < 5; i++) await l.page.mouse.wheel(0, -60); await l.page.keyboard.up("Control"); await l.page.mouse.down(); for (let i = 1; i <= 6; i++) { await l.page.mouse.move(mid[0] - i * 14, mid[1]); await wait(l.page, 16); } await l.page.mouse.up(); await wait(l.page, 600); const s1 = await l.look(); is("the body only turns then, and the set goes on", s1.near === 1 && s1.drag < s0.drag - 0.5 && s1.phase !== "held", [s0, s1]);
  const tries = l.page.locator("[role=dialog] [class*=tries] button"); await l.page.getByRole("button", { name: "Stop", exact: true }).first().click(); await l.slider.waitFor(); await l.page.waitForFunction(() => !document.querySelector("input[type=range]").disabled); await l.body(HEAR); const w0 = await l.look(); for (const u of ["100", "900", "250", "1000", "0", "600"]) { await l.slider.fill(u); await wait(l.page, 120); } await l.page.getByRole("button", { name: l.say("body.play"), exact: true }).click(); await wait(l.page, 6000); const w1 = await l.look(); await l.shot("waiting");
  is("while it waits, going through it counts nothing", w1.rep === w0.rep && w1.set === w0.set && (await l.page.evaluate(() => window.heard.length)) === 0, [w0, w1, await l.page.evaluate(() => window.heard)]);
  is("the bar can be reached with Tab inside the coach's panel", await (async () => { for (let i = 0; i < 25; i++) { await l.page.keyboard.press("Tab"); if (await l.slider.evaluate((e) => e === document.activeElement)) return true; } return false; })());
  await l.slider.fill("500"); await tries.filter({ hasText: "wrong" }).first().click(); await wait(l.page, 1500); const d = await l.look(); is("the list of warning signs takes the slider away, and the body is whole", (await l.slider.count()) === 0 && !d.free && (await l.body("s.scrub(0.5)")) === false && d.near === 1, d); is("no sign is on the body beside a warning", (await l.body("s.signs.seen.size")) === 0, await l.body("[...s.signs.seen]")); await l.body("s.come(2)"); await wait(l.page, 600); is("and nobody can come closer then", (await l.look()).near === 1, await l.look()); await l.shot("signs");
  is("nothing broke in the lesson", l.broke.length === 0, l.broke); await l.context.close();

  // ---- every language fits, and every target is large enough
  for (const [w, h, languages] of [[360, 640, LANGUAGES], [390, 844, ["en", "ta", "ml"]], [1280, 720, LANGUAGES], [1440, 900, ["en", "ta"]]]) for (const language of languages) {
    const q = await person({ size: [w, h], phone: w < 500, language }); await q.open("squat"); await q.shot(`library-${w}-${language}`);
    const off = await q.page.evaluate(() => { const r = document.querySelector("input[type=range]"), bar = r.closest("div").parentElement, out = []; if (document.documentElement.scrollWidth > innerWidth + 1) out.push("the page is wider"); for (const e of bar.querySelectorAll("button, input")) { const b = e.getBoundingClientRect(); if (b.height < 44 || b.width < 44) out.push(`${e.textContent || "slider"} ${b.width}x${b.height}`); if (b.right > innerWidth || b.left < 0) out.push(`${e.textContent || "slider"} is off the page`); if (e.scrollWidth > e.clientWidth + 1 && e.tagName === "BUTTON") out.push(`${e.textContent} is cut`); } if (r.getBoundingClientRect().width < 90) out.push("the slider is short"); return out; });
    is(`${w}x${h} ${language}: it fits`, off.length === 0 && q.broke.length === 0, [off, q.broke]); await q.context.close();
  }
} catch (e) { is("the walk came to its end", false, e.message); }
await browser.close();
console.log(bad.length ? `${bad.length} not right` : "all right"); process.exit(bad.length ? 1 : 0);
