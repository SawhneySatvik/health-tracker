// The first page as one story: every scene comes to rest with its words, back and forward, the body can be turned and touched, a line can be heard, and nothing is asked of our server.
// node tests/story.mjs [url] [folder for pictures, or -] [parts, such as reach,names]     The page has to be built with "front", "story" and "body" on.
import { mkdirSync } from "node:fs";
import { openBrowser } from "./pictures.browser.mjs";

const [url = "http://127.0.0.1:3310", where, parts = ""] = process.argv.slice(2), folder = where === "-" ? undefined : where, only = parts.split(",").filter(Boolean), browser = await openBrowser();
/** One part of the test. All of them run unless some are named. */
const part = async (name, does) => { if (only.length && !only.includes(name)) return; try { await does(); } catch (e) { is(`${name}: ran to its end`, false, String(e).split("\n").slice(0, 3).join(" ")); } };
let bad = 0; const is = (what, ok, more = "") => { if (!ok) bad++; console.log(`${ok ? "ok  " : "NOT "} ${what}${ok || !more ? "" : `: ${more}`}`); };
if (folder) mkdirSync(folder, { recursive: true });
const SIZES = [["phone", 390, 844], ["short phone", 360, 640], ["tablet", 768, 1024], ["laptop", 1440, 900], ["small laptop", 1280, 720], ["phone on its side", 844, 390]];

/** What is written in a scene and runs out of the page, or into something else that is written there. */
const cutOff = (page, i) => page.evaluate((i) => {
  const scene = document.querySelectorAll("article")[i], out = [], all = [...scene.querySelectorAll("h1, h2, p, b, dt, dd, small, button, a, canvas, li > div > span:not(.unseen)")].filter((el) => !el.closest(".unseen") && getComputedStyle(el).display !== "none" && el.getBoundingClientRect().width > 2);
  const slides = (el) => { for (let e = el; e && e !== scene; e = e.parentElement) if (/auto|scroll/.test(getComputedStyle(e).overflowX)) return true; return false; }, more = scene.scrollHeight > scene.clientHeight + 1 && /auto/.test(getComputedStyle(scene).overflowY);
  for (const el of all) { const r = el.getBoundingClientRect(); if (!slides(el) && (r.left < -1 || r.right > innerWidth + 1 || (!more && r.bottom > innerHeight + 1) || r.top < 0)) out.push(`"${(el.textContent || el.tagName).slice(0, 30)}" leaves the page`); if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).display !== "inline" && !slides(el)) out.push(`"${el.textContent.slice(0, 30)}" is wider than its room`); }
  const lines = [...scene.children].filter((el) => getComputedStyle(el).display !== "none" && !el.hasAttribute("data-aside")).map((el) => [el, el.getBoundingClientRect()]); lines.forEach(([a, x], n) => lines.slice(n + 1).forEach(([b, y]) => { if (x.bottom > y.top + 2 && y.bottom > x.top + 2 && x.right > y.left + 2 && y.right > x.left + 2) out.push(`"${a.textContent.slice(0, 20)}" touches "${b.textContent.slice(0, 20)}"`); }));
  const top = [...document.querySelectorAll("header > *")].filter((el) => getComputedStyle(el).visibility !== "hidden").map((el) => el.getBoundingClientRect()).filter((r) => r.width), title = document.createRange(); title.selectNodeContents(scene.querySelector("h1, h2"));
  const text = [...title.getClientRects()], next = scene.querySelector("p").getBoundingClientRect(); for (const r of text) if (top.some((t) => r.top < t.bottom - 1 && r.bottom > t.top && r.right > t.left && r.left < t.right)) out.push("the title runs into the header");
  if (next.height && Math.max(...text.map((r) => r.bottom)) > next.top + 6) out.push("the title lies on the words below it");
  const hint = scene.querySelector("[data-aside]")?.getBoundingClientRect(); if (hint && text.some((r) => hint.right > r.left && hint.left < r.right && hint.bottom > r.top + 4 && hint.top < r.bottom - 4)) out.push("the hint lies on the title"); if (hint && (hint.left < 0 || hint.right > innerWidth || hint.top < 56)) out.push("the hint leaves its room");
  const go = scene.querySelector("a[href='/try']"); if (go && go.getBoundingClientRect().bottom > innerHeight) out.push("the way in is below the page");
  // the first and the last scene always have a way in on screen, of their own or in the header
  if (scene.dataset.here === "true" && (!scene.previousElementSibling || !scene.nextElementSibling) && ![go, document.querySelector("header a[href='/try']")].some((e) => { const r = e?.getBoundingClientRect(); return r?.width && r.top >= 0 && r.bottom <= innerHeight && getComputedStyle(e).visibility !== "hidden"; })) out.push("no way in on screen");
  return [...new Set(out)];
}, i);
const stands = (page, i) => page.waitForFunction((i) => { const s = document.querySelectorAll("article")[i].style; return s.getPropertyValue("--title") === "1" && Number(s.getPropertyValue("--words")) === 1; }, i, { timeout: 9000 }).then(() => true, () => false);
const open = async (o, path = "/", lang = "en", own = browser) => {
  const context = await own.newContext({ serviceWorkers: "block", ...o }), page = await context.newPage(), asked = [], errors = [];
  page.on("request", (r) => asked.push(new URL(r.url()).pathname)); page.on("pageerror", (e) => errors.push(e.message.slice(0, 200)));
  await context.addInitScript((l) => localStorage.setItem("taal.language", l), lang); await context.addInitScript(() => addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = "nextjs-portal{display:none}"; document.head.append(s); }));
  await page.goto(url + path); await page.locator("article").first().waitFor(); return { context, page, asked, errors };
};

await part("scenes", async () => {
for (const [name, width, height] of SIZES) {
  const touch = Math.min(width, height) < 700, { context, page, asked, errors } = await open({ viewport: { width, height }, hasTouch: touch, colorScheme: "dark" });
  is(`${name}: the headline and the way in are there before any 3D`, (await page.getByRole("heading", { level: 1 }).isVisible()) && (await page.locator("article").first().getByRole("link", { name: "Try one minute" }).isVisible()) && !asked.includes("/body/person.bin"));
  const body = await page.waitForSelector('[data-story="body"]', { timeout: 30000 }).then(() => true, () => false); is(`${name}: the live body comes by itself`, body);
  is(`${name}: and then no film of the lake is fetched`, !asked.some((a) => /lake-(night|day)\.mp4/.test(a)), asked.filter((a) => a.endsWith("mp4")).join(" "));
  await page.waitForTimeout(3500);
  const count = await page.locator("article").count(), dots = page.locator("nav button");
  // down by the keyboard, a scene at a time, and up again by the squares at the edge
  for (let i = 0; i < count; i++) {
    if (i) await page.keyboard.press("ArrowDown");
    const there = await stands(page, i); await page.waitForTimeout(1300); const cut = await cutOff(page, i);
    is(`${name}: scene ${i + 1} stands, whole`, there && !cut.length, there ? cut.slice(0, 3).join("; ") : "its words never came"); if (folder) await page.screenshot({ path: `${folder}/${name.replaceAll(" ", "-")}-${i + 1}.png` });
    if (i && i < count - 1 && width > height * 0.9) is(`${name}: scene ${i + 1} has one main way on`, await page.locator("header a[href='/try']").isVisible());
  }
  for (const i of [count - 2, 2, 1, 0]) { await dots.nth(i).click(); is(`${name}: back to scene ${i + 1}`, await stands(page, i)); }
  // wherever a hand happens to stop, one scene stands whole
  const all = await page.evaluate(() => document.body.scrollHeight - innerHeight), half = [];
  for (const u of [0.05, 0.11, 0.17, 0.24, 0.31, 0.38, 0.46, 0.55, 0.7, 0.86, 0.95]) { await page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), all * u); await page.waitForTimeout(1900); const i = await page.evaluate(() => [...document.querySelectorAll("article")].findIndex((a) => Number(a.style.getPropertyValue("--words")) === 1)), cut = i < 0 ? ["nothing stands"] : await cutOff(page, i); if (cut.length) half.push(`${u} in scene ${i + 1}: ${cut[0]}`); }
  is(`${name}: wherever a hand stops, a scene stands whole`, !half.length, half.join("; "));
  // a flick over everything, and back
  await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: "instant" })); const end = await stands(page, count - 1); await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" })); is(`${name}: a flick to the end and back`, end && (await stands(page, 0)));
  is(`${name}: our server was asked for nothing`, !asked.some((a) => a.startsWith("/api")), asked.filter((a) => a.startsWith("/api")).join(" ")); is(`${name}: no error`, !errors.length, errors[0]);
  await context.close();
}
});

await part("hand", async () => {
for (const [name, width, height] of [["phone", 390, 844], ["laptop", 1440, 900]]) {
  const { context, page, asked } = await open({ viewport: { width, height }, hasTouch: name === "phone", colorScheme: "light" });
  await page.waitForSelector('[data-story="body"]', { timeout: 30000 }); await page.waitForTimeout(2600);
  const hand = page.getByRole("slider"), r = await hand.boundingBox(), named = page.locator("[role=status] b"); let word = "";
  // she stands somewhere in there: a few taps from the middle outwards find her
  for (const v of [0.45, 0.6, 0.3]) for (const u of [0.5, 0.42, 0.58, 0.34, 0.26, 0.66]) { if (word) break; const [x, y] = [r.x + r.width * u, r.y + r.height * v]; if (name === "phone") await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); await page.waitForTimeout(500); word = (await named.allInnerTexts()).join(); }
  is(`${name}: a tapped part says its name`, word.length > 2, "nothing was named"); if (folder) await page.screenshot({ path: `${folder}/${name}-named.png` });
  if (word) { const n = await named.boundingBox(); is(`${name}: the name is inside the page`, n.x >= 0 && n.x + n.width <= width && n.y >= 0, JSON.stringify(n)); }
  await page.waitForTimeout(4600); is(`${name}: and the name goes again`, !(await named.count()));
  const way = async () => Number(await hand.getAttribute("aria-valuenow")), before = await way();
  await page.mouse.move(r.x + r.width * 0.3, r.y + r.height * 0.5); await page.mouse.down(); for (let i = 1; i <= 10; i++) await page.mouse.move(r.x + r.width * 0.3 + i * 9, r.y + r.height * 0.5); await page.mouse.up(); await page.waitForTimeout(300);
  const turned = await way(); is(`${name}: a drag turns the body`, Math.abs(turned - before) > 20, `${before} to ${turned}`); if (folder) { await page.waitForTimeout(700); await page.screenshot({ path: `${folder}/${name}-turned.png` }); }
  await hand.focus(); await page.keyboard.press("ArrowLeft"); await page.waitForTimeout(200); is(`${name}: so does an arrow key`, (await way()) !== turned);
  // the last scene: one line in ten languages
  await page.locator("nav button").last().click(); await stands(page, (await page.locator("article").count()) - 1); await page.waitForTimeout(600);
  const lines = page.locator("article").last().locator("button[lang]"); is(`${name}: one line in ten languages, all at once`, (await lines.count()) === 10);
  is(`${name}: nothing was heard by itself`, !asked.some((a) => /\/lines\//.test(a)));
  const boxes = await lines.evaluateAll((all) => all.map((b) => b.getBoundingClientRect().height)); is(`${name}: each is tall enough for a finger`, Math.min(...boxes) >= 44, `${Math.min(...boxes)}`);
  await page.locator("#language [lang=ta]").click(); const heard = await page.waitForRequest((q) => /\/lines\/ta\/.+\.(mp3|m4a|ogg|opus|wav)$/.test(q.url()), { timeout: 5000 }).then(() => true, () => asked.some((a) => /\/lines\/ta\/.+\.(mp3|m4a|ogg|opus|wav)$/.test(a))); is(`${name}: a tap plays the recorded line`, heard, asked.filter((a) => a.includes("/lines/")).join(" "));
  await context.close();
}
});

await part("cost", async () => {
// the body costs nothing where it isn't seen: the stage draws on a canvas that is not in the page, so every drawing on such a canvas is counted
{
  const { context, page } = await open({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" }); await context.addInitScript(() => { window.drawn = 0; for (const k of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"]) { const was = WebGL2RenderingContext.prototype[k]; WebGL2RenderingContext.prototype[k] = function (...a) { if (!this.canvas.isConnected) window.drawn++; return was.apply(this, a); }; } });
  await page.reload(); await page.waitForSelector('[data-story="body"]', { timeout: 30000 }); const drawn = async (i) => { await page.evaluate((i) => document.querySelectorAll("nav button")[i].click(), i); await page.waitForTimeout(4000); await page.evaluate(() => { window.drawn = 0; }); await page.waitForTimeout(1000); return page.evaluate(() => window.drawn); };
  const [seen, plate, people] = [await drawn(0), await drawn(3), await drawn(5)]; is("the body is drawn while it is seen, and not in a scene without it", seen > 0 && plate === 0 && people === 0, `${seen}, ${plate}, ${people}`); await context.close();
}
});

await part("languages", async () => {
// all ten languages: the scenes are laid out from the start, so each can be measured without going there
for (const lang of ["en", "hi", "bn", "ta", "te", "mr", "gu", "kn", "ml", "od"]) {
  const { context, page } = await open({ viewport: { width: 390, height: 844 }, colorScheme: "light" }, "/", lang), out = []; await page.waitForSelector('[data-story="body"]', { timeout: 30000 }).catch(() => out.push("no body")); await page.waitForTimeout(400);
  const count = await page.locator("article").count();
  for (const [, width, height] of SIZES) { await page.setViewportSize({ width, height }); await page.waitForTimeout(450); for (let i = 0; i < count; i++) for (const c of await cutOff(page, i)) out.push(`${width}x${height} scene ${i + 1}: ${c}`); }
  is(`${lang}: nothing cut off and nothing touching, in every scene at every size`, !out.length, out.slice(0, 4).join("; ")); await context.close();
}
});

await part("less", async () => {
// who asks for less keeps the pictures, and gets no 3D
{
  const { context, page, asked } = await open({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }); await page.waitForTimeout(5000);
  is("less movement: no body, no film", (await page.locator('[data-story="films"]').count()) === 1 && !asked.some((a) => /person\.bin|\.mp4/.test(a)), asked.filter((a) => /person\.bin|\.mp4/.test(a)).join(" "));
  await page.keyboard.press("ArrowDown"); is("less movement: the scenes still stand", await stands(page, 1)); await context.close();
}
{
  const { context, page } = await open({ viewport: { width: 390, height: 844 }, javaScriptEnabled: false }), count = await page.locator("article").count(); let read = 0;
  for (let i = 0; i < count; i++) if (await page.locator("article").nth(i).getByRole("heading").isVisible()) read++;
  is("no scripts: every scene can be read, one after another", count > 5 && read === count, `${read} of ${count}`); await context.close();
}
});

// what an agent that didn't build the page found, each with the check that would have found it
const PHONES = [["phone", 390, 844], ["short phone", 360, 640], ["phone on its side", 844, 390]], ALL = ["en", "hi", "bn", "ta", "te", "mr", "gu", "kn", "ml", "od"], go = (page, i) => page.locator("nav button").nth(i).evaluate((b) => b.click()), lives = (page) => page.waitForSelector('[data-story="body"]', { timeout: 30000 });
/** What nobody can get to in a scene, or gets to only by luck: hidden behind an edge that doesn't scroll, or that scrolls without a sign. */
const lost = (page, i, plain = false) => page.evaluate(async ([i, plain]) => {
  // what stands over the words at the top and at the foot
  const scene = document.querySelectorAll("article")[i], out = [], over = [...document.querySelectorAll("header > *")].filter((e) => getComputedStyle(e).visibility !== "hidden" && e.getBoundingClientRect().width).map((e) => e.getBoundingClientRect()), head = Math.max(...over.filter((r) => r.y < innerHeight / 2).map((r) => r.bottom)), foot = Math.min(innerHeight, ...over.filter((r) => r.y > innerHeight / 2).map((r) => r.top));
  const words = [...scene.querySelectorAll("h1, h2, p, b, dt, dd, small, a, button, canvas, li, span")].filter((el) => !el.closest(".unseen, [data-aside], [aria-hidden=true]") && (el.matches("canvas") || [...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim())) && getComputedStyle(el).display !== "none" && el.getBoundingClientRect().width > 2);
  const scrolls = scene.scrollHeight > scene.clientHeight + 2, sign = document.querySelector("[data-more]"), signed = () => sign && sign.getBoundingClientRect().height >= 44 && getComputedStyle(sign).visibility !== "hidden";
  // a row that slides sideways hides what is in it, and shows nothing of it
  for (const el of words) for (let e = el.parentElement; e && e !== scene.parentElement; e = e.parentElement) if (/auto|scroll/.test(getComputedStyle(e).overflowX) && e.scrollWidth > e.clientWidth + 2) out.push(`"${(el.textContent || el.tagName).slice(0, 24)}" is in a row that slides out of sight`);
  // Seen whole. Only what is taller than the room itself may be seen part by part, and then its beginning and its end both have to come by. It scrolls six pixels at a time, so what is nearly as tall as the room counts as taller.
  const parts = new Map(), see = () => { const r = scene.getBoundingClientRect(), top = Math.max(0, head - 6, scrolls ? r.top : 0), bottom = Math.min(foot, scrolls ? r.bottom : foot) + 2; return new Set(words.filter((el) => {
    const b = el.getBoundingClientRect(), begins = b.top >= top && b.top < bottom - 20, ends = b.bottom <= bottom && b.bottom > top + 20; if (b.left < -1 || b.right > innerWidth + 1) return false; if (begins && ends) return true;
    if (!scrolls || b.height <= bottom - top - 6 || el.matches("a, button")) return false; const p = parts.get(el) ?? {}; parts.set(el, p); p.begins ||= begins; p.ends ||= ends; return p.begins && p.ends; })); };
  // nothing of the header may run off the window either
  for (const r of over) if (r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.push("the header runs off the window");
  // the first and the last scene always have a way in on screen, of their own or in the header
  if (plain && (!scene.previousElementSibling || !scene.nextElementSibling) && ![scene.querySelector("a[href='/try']"), document.querySelector("header a[href='/try']")].some((e) => { const r = e?.getBoundingClientRect(); return r?.width && r.top >= 0 && r.bottom <= innerHeight && getComputedStyle(e).visibility !== "hidden"; })) out.push("no way in on screen");
  // a number to call stands in one piece
  for (const dt of scene.querySelectorAll("dt")) { const all = document.createRange(); all.selectNodeContents(dt); if (all.getClientRects().length > 1 || dt.scrollWidth > dt.clientWidth + 1) out.push(`"${dt.textContent}" is broken in two`); }
  const at = scene.scrollTop; scene.scrollTop = 0; await new Promise((ok) => setTimeout(ok, 120)); const seen = see();
  if (scrolls) { if (!/auto|scroll/.test(getComputedStyle(scene).overflowY)) out.push("it is longer than its room and doesn't scroll"); if (!signed()) out.push("it scrolls, and nothing says so"); else if (Math.abs(sign.getBoundingClientRect().bottom - scene.getBoundingClientRect().bottom) > 3) out.push("the sign lies on the words"); for (let y = 0; y <= scene.scrollHeight; y += 6) { scene.scrollTop = y; for (const el of see()) seen.add(el); } scene.scrollTop = at; }
  for (const el of words) if (!seen.has(el)) out.push(`"${(el.textContent || el.tagName).trim().slice(0, 30)}" can't be reached`);
  return [...new Set(out)];
}, [i, plain]);
/** How much of the picture's place is a picture, 0 to 1: everything that isn't the bare ground. The words and buttons are taken away for the moment of looking. */
const picture = async (page) => {
  const { width, height } = page.viewportSize(), tall = width / height < 0.9, clip = tall ? { x: 0, y: 70, width, height: height * 0.2 } : { x: width * 0.62, y: height * 0.15, width: width * 0.34, height: height * 0.7 };
  const cover = await page.addStyleTag({ content: "[data-first]{opacity:0 !important}" }), png = (await page.screenshot({ clip })).toString("base64"); await cover.evaluate((e) => e.remove());
  return page.evaluate(async (d) => { const img = new Image(); img.src = `data:image/png;base64,${d}`; await img.decode(); const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const g = c.getContext("2d"); g.drawImage(img, 0, 0); const a = g.getImageData(0, 0, c.width, c.height).data, ground = document.createElement("canvas").getContext("2d"); ground.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--page").trim(); ground.fillRect(0, 0, 1, 1); const [r, gr, b] = ground.getImageData(0, 0, 1, 1).data; let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.max(Math.abs(a[i] - r), Math.abs(a[i + 1] - gr), Math.abs(a[i + 2] - b)) > 6) n++; return n / (a.length / 4); }, png);
};
const scenesOf = async (page, does, wait = 700) => { const n = await page.locator("article").count(), out = []; for (let i = 0; i < n; i++) { await go(page, i); if (!(await stands(page, i))) { out.push(`scene ${i + 1} never stood`); continue; } await page.waitForTimeout(wait); for (const w of await does(i)) out.push(`scene ${i + 1}: ${w}`); } return out; };

await part("reach", async () => {
  for (const lang of ALL) { const out = []; for (const [, width, height] of PHONES) { const { context, page } = await open({ viewport: { width, height }, hasTouch: true, isMobile: true, reducedMotion: "reduce" }, "/", lang); for (const w of await scenesOf(page, (i) => lost(page, i, true), 250)) out.push(`${width}x${height} ${w}`); await context.close(); } is(`${lang}: on a phone, upright and on its side, everything can be reached and nothing hides`, !out.length, `${out.length}: ${out.slice(0, 5).join("; ")}`); }
});
await part("letters", async () => {
  // Twice the letters, in both ways a person can ask for them: on the page itself, and in the settings of the browser, where the page's own widths change with them.
  const large = await openBrowser(false, ["--blink-settings=defaultFontSize=32"]);
  for (const lang of ALL) {
    const out = []; for (const [width, height, big, own] of [[360, 640, 200], [390, 844, 200], [390, 844, 130], [844, 390, 200], [1440, 900, 200], [360, 640, 200, large], [390, 844, 200, large], [844, 390, 200, large], [1440, 900, 200, large]]) {
      const { context, page } = await open({ viewport: { width, height }, hasTouch: width < 900, isMobile: width < 900, reducedMotion: "reduce" }, "/", lang, own); if (!own) await page.evaluate((b) => { document.documentElement.style.fontSize = `${b}%`; }, big); await page.waitForTimeout(500);
      if (own && !(await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize) === 32))) out.push("the browser's letters didn't grow");
      for (const w of await scenesOf(page, (i) => lost(page, i), 250)) out.push(`${width}x${height} at ${big}%${own ? " in the browser" : ""} ${w}`); await context.close();
    }
    is(`${lang}: with letters twice as large everything can be reached`, !out.length, `${out.length}: ${out.slice(0, 5).join("; ")}`);
  }
  await large.close();
});
await part("fingers", async () => {
  for (const [name, width, height] of PHONES) {
    const { context, page } = await open({ viewport: { width, height }, hasTouch: true, isMobile: true }); await lives(page);
    const small = async () => page.evaluate(() => [...document.querySelectorAll("[data-first] a, [data-first] button")].filter((e) => { const s = getComputedStyle(e), at = e.closest("article"); return s.visibility !== "hidden" && (!at || at.dataset.here === "true") && e.getBoundingClientRect().width; }).map((e) => { const r = e.getBoundingClientRect(); return r.width < 43.5 || r.height < 43.5 ? `${(e.getAttribute("aria-label") || e.textContent).slice(0, 20)} ${Math.round(r.width)}x${Math.round(r.height)}` : ""; }).filter(Boolean));
    const out = await scenesOf(page, small, 300); is(`${name}: whatever can be tapped is 44 px or more`, !out.length, `${out.length}: ${out.slice(0, 6).join("; ")}`); await context.close();
  }
});
await part("ways", async () => {
  for (const [name, width, height] of [...PHONES, ["laptop", 1440, 900]]) {
    const { context, page } = await open({ viewport: { width, height }, hasTouch: width < 900, isMobile: width < 900 }); await lives(page);
    const out = await scenesOf(page, async () => { const miss = [], walk = await page.locator("[data-first] a[href='/demo']").count(); for (const href of [walk ? "/demo" : "/example", "/film"]) { const n = await page.evaluate((href) => [...document.querySelectorAll(`[data-first] a[href='${href}']`)].filter((e) => { const r = e.getBoundingClientRect(), top = r.width && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return top && (e === top || e.contains(top)); }).length, href); if (n !== 1) miss.push(`${n} ways to ${href}`); } return miss; }, 700);
    is(`${name}: the example, or the walk through it, and the film are one tap away in every scene`, !out.length, out.slice(0, 5).join("; ")); await context.close();
  }
});
await part("words", async () => {
  const { context, page } = await open({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" }), text = (await page.locator("main").innerText()).replace(/\s+/g, " ");
  is("it says that it is a coach and not a doctor, and what it does in danger", /coach, not a doctor/i.test(text) && /danger/i.test(text) && /people to call/i.test(text));
  is("the count that is made up says so", /example/i.test(await page.locator("#sees").innerText()));
  is("a language that isn't ready is no button, and says so without a tap", !(await page.locator("#hello button[lang=pa]").count()) && /ਪੰਜਾਬੀ is on its way/.test(await page.locator("#hello").innerText()));
  await context.close();
});
await part("names", async () => {
  for (const [name, i] of [["sees", 2], ["mind", 4], ["language", 6]]) { const { context, page } = await open({ viewport: { width: 1440, height: 900 } }, `/#${name}`); is(`/#${name} goes to its scene`, await stands(page, i)); await context.close(); }
  const { context, page } = await open({ viewport: { width: 390, height: 844 } }); await lives(page); await page.evaluate(() => { location.hash = "people"; }); is("so does a name that changes on the page", await stands(page, 5));
  await page.evaluate(() => { location.hash = "ask"; }); await stands(page, 1); await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: "instant" })); await stands(page, 6); await page.evaluate(() => { location.hash = "mind"; }); await stands(page, 4);
  await page.goBack(); is("and Back goes to where they were, not to where the name says", await stands(page, 6)); await context.close();
});
await part("line", async () => {
  for (const [name, width, height, after] of [["phone", 390, 844, 0], ["phone", 390, 844, 900], ["laptop", 1440, 900, 900]]) {
    const { context, page } = await open({ viewport: { width, height }, colorScheme: "dark" }); if (after) await page.waitForTimeout(after); await context.setOffline(true); await page.waitForTimeout(6000);
    const says = (i) => page.evaluate((i) => Boolean(document.querySelectorAll("article")[i].querySelector("[data-state='offline'], [data-state='error']")), i), seen = [];
    const wrong = await scenesOf(page, async (i) => { const share = await picture(page), told = await says(i); seen.push(share.toFixed(2)); return share < 0.4 && !told ? ["no picture, and nothing says so"] : share >= 0.4 && told && i ? ["it says that a picture is missing, and it is there"] : []; }, 900); is(`${name}, no line after ${after} ms: a scene without its picture says so`, !wrong.length, `${wrong.slice(0, 4).join("; ")} (${seen.join(" ")})`);
    is(`${name}, no line after ${after} ms: there is a scene without its picture to look at`, seen.some((x) => x < 0.4), seen.join(" "));
    if (folder) { await go(page, 2); await stands(page, 2); await page.waitForTimeout(900); await page.screenshot({ path: `${folder}/line-${width}-${after}-off.png` }); }
    await go(page, 0); await context.setOffline(false); is(`${name}, no line after ${after} ms: when it is back the body comes by itself`, await page.waitForSelector('[data-story="body"]', { timeout: 25000 }).then(() => true, () => false));
    const left = await scenesOf(page, async (i) => { const share = await picture(page); return [...((await says(i)) ? ["still says that something is missing"] : []), ...(share < 0.4 ? [`still has no picture (${share.toFixed(2)})`] : [])]; }, 1200); is(`${name}, no line after ${after} ms: and so do the pictures`, !left.length, left.slice(0, 4).join("; ")); await context.close();
  }
});
await part("reload", async () => {
  for (const [scene, i] of [["ask", 1], ["sees", 2], ["mind", 4], ["language", 6]]) {
    const { context, page, asked } = await open({ viewport: { width: 390, height: 844 }, colorScheme: "dark" }); await lives(page); await go(page, i); await stands(page, i); asked.length = 0; await page.reload(); await page.waitForTimeout(700); const early = await page.locator("article").nth(i).innerText(); await lives(page); await page.waitForTimeout(1500);
    const others = asked.filter((a) => /\/places\/(lake|gym|turn|bank|reeds)-/.test(a)); is(`a reload in "${scene}" shows nobody else first`, !others.length, [...new Set(others)].join(" ")); if (scene === "sees") is("and its count doesn't jump", /: 2/.test(early), early.replace(/\s+/g, " ").slice(-90)); await context.close();
  }
});
await part("early", async () => {
  for (const [name, width, height, x, y] of [["phone", 390, 844, 118, 235], ["laptop", 1440, 900, 1065, 470]]) {
    const { context, page } = await open({ viewport: { width, height }, hasTouch: width < 700 }), named = page.locator("[role=status] b"), tap = () => (width < 700 ? page.touchscreen.tap(x, y) : page.mouse.click(x, y)); await lives(page); await tap();
    is(`${name}: a tap as soon as the body is there gets its answer`, await named.waitFor({ timeout: 5000 }).then(() => true, () => false)); await context.close();
  }
});
await part("company", async () => {
  // where the header stands, with the header taken away: the plain figure is the only white thing in the gym at night
  for (const [name, width, height] of PHONES.slice(0, 2)) { const { context, page } = await open({ viewport: { width, height }, colorScheme: "dark", hasTouch: true, isMobile: true }); await lives(page); await go(page, 2); await stands(page, 2); await page.waitForTimeout(3500); let white = 0;
    const box = await page.locator("header > *").first().boundingBox(); await page.addStyleTag({ content: "header{opacity:0}" });
    for (let n = 0; n < 5; n++) { const png = (await page.screenshot({ clip: box })).toString("base64"); white = Math.max(white, await page.evaluate(async (d) => { const img = new Image(); img.src = `data:image/png;base64,${d}`; await img.decode(); const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const g = c.getContext("2d"); g.drawImage(img, 0, 0); const a = g.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.min(a[i], a[i + 1], a[i + 2]) > 130) n++; return n / (a.length / 4); }, png)); await page.waitForTimeout(700); }
    is(`${name}: the header isn't on the plain figure's head`, white < 0.01, `${(white * 100).toFixed(1)}% of its place is the figure`); await context.close(); }
});
await part("room", async () => {
  for (const lang of ALL) { const out = []; for (const [, width, height] of PHONES.slice(0, 2)) { const { context, page } = await open({ viewport: { width, height }, hasTouch: true, isMobile: true, colorScheme: "light" }, "/", lang); await lives(page);
    // the header's row ends at 58 px. Below it a head and a chest need as much again and a little more
    const top = await page.locator("#language h2").evaluate((e) => e.getBoundingClientRect().top); if (top < 170) out.push(`${width}x${height}: the words of the last scene begin at ${Math.round(top)} px`); if (!(await page.locator("#language > p").first().isVisible())) out.push(`${width}x${height}: "tap a line" isn't there`);
    await page.waitForTimeout(5500); const hint = await page.locator("[data-aside]").evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
    // it lies on no word either
    const over = await page.evaluate((h) => [...document.querySelectorAll("#hello > :not(.unseen), header > *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && getComputedStyle(e).visibility !== "hidden" && r.right > h.x && r.left < h.x + h.width && r.bottom > h.y && r.top < h.y + h.height; }).length, hint); if (over) out.push(`${width}x${height}: the hint lies on the words`);
    for (const [u, v] of [[0.08, 0.2], [0.08, 0.8], [0.3, 0.5]]) { await page.touchscreen.tap(hint.x + hint.width * u, hint.y + hint.height * v); await page.waitForTimeout(350); const word = (await page.locator("[role=status] b").allInnerTexts()).join(); if (word) { out.push(`${width}x${height}: the hint lies on the body (${word})`); break; } } await context.close(); }
    is(`${lang}: the last scene keeps its body, and the hint stands beside it`, !out.length, out.join("; ")); }
});
await part("instead", async () => {
  const { context, page, asked } = await open({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }); await go(page, 1); await stands(page, 1); await page.waitForTimeout(1500); const got = asked.filter((a) => /^\/places\//.test(a));
  is("without the live body the second scene shows the lunge it speaks of", got.some((a) => /\/lunge-/.test(a)) && !got.some((a) => /\/turn-/.test(a)), got.join(" ")); await context.close();
});
await part("card", async () => {
  // the body's drawing is square and isn't in the page itself; the field's own drawing is left alone
  const { context, page, errors } = await open({ viewport: { width: 1440, height: 900 } }); await context.addInitScript(() => { window.drawn = []; const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, o) { const c = get.call(this, kind, o); if (c && /webgl/.test(kind) && !window.drawn.includes(c)) window.drawn.push(c); return c; }; });
  await page.reload(); await lives(page); await page.waitForTimeout(2500);
  const lose = () => page.evaluate(() => { window.gone = window.drawn.filter((g) => !g.canvas.isConnected && g.canvas.width === g.canvas.height && g.canvas.width > 400 && !g.isContextLost()).map((g) => g.getExtension("WEBGL_lose_context")); window.gone.forEach((g) => g.loseContext()); return window.gone.length; });
  is("the body has one drawing to lose", (await lose()) === 1); is("when the graphics card takes it away the pictures take over", await page.waitForSelector('[data-story="films"]', { timeout: 5000 }).then(() => true, () => false));
  await go(page, 1); is("and the page goes on", await stands(page, 1)); await page.waitForTimeout(1200); const share = await picture(page); is("with a picture behind it", share > 0.4, share.toFixed(2));
  await page.evaluate(() => window.gone.forEach((g) => g.restoreContext())); is("when it is given back the body is there again", await page.waitForSelector('[data-story="body"]', { timeout: 8000 }).then(() => true, () => false)); await page.waitForTimeout(1500); if (folder) await page.screenshot({ path: `${folder}/card-back.png` });
  is("and nothing went wrong on the way", !errors.length, errors.join("; ")); await context.close();
});
await part("leaving", async () => {
  const { context, page } = await open({ viewport: { width: 390, height: 844 } }); await context.addInitScript(() => { window.held = 0; const add = window.addEventListener, off = window.removeEventListener, all = new Map(), key = (t, f, o) => `${t}|${typeof o === "object" ? !!o?.capture : !!o}`; window.addEventListener = function (t, f, o) { if (f) { const m = all.get(f) ?? new Set(); if (!m.has(key(t, f, o))) { m.add(key(t, f, o)); all.set(f, m); window.held++; o?.signal?.addEventListener("abort", () => { if (m.delete(key(t, f, o))) window.held--; }); } } return add.call(window, t, f, o); }; window.removeEventListener = function (t, f, o) { if (f && all.get(f)?.delete(key(t, f, o))) window.held--; return off.call(window, t, f, o); }; });
  await page.reload(); await lives(page); const round = async () => { await page.evaluate(() => { [...document.querySelectorAll("a[href='/credits']")][0].click(); }); await page.waitForURL("**/credits"); await page.waitForTimeout(2600); const n = await page.evaluate(() => window.held); await page.evaluate(() => history.back()); await lives(page); await page.waitForTimeout(400); return n; };
  await round(); const first = await round(); await round(); const third = await round(); is("a visit that nobody touched leaves nothing behind", third <= first, `${first} listeners after two visits, ${third} after four`); await context.close();
});

await browser.close();
console.log(bad ? `${bad} not as they should be` : "all as it should be"); process.exitCode = bad ? 1 : 0;
