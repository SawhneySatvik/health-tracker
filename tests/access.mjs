// Every screen for someone who can't use a mouse, can't see the screen, needs large letters, or gets sick from movement.
//
//   node tests/access.mjs [http://127.0.0.1:3310] [words in a name ...]
//
// It asks axe (a free checker that comes with our linter) about each screen, walks through it with the Tab key alone,
// doubles the letters, makes the window as small as a laptop at 400%, and looks for anything that moves when movement is off.
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { openBrowser, settle, windowFor } from "./pictures.browser.mjs";

const args = process.argv.slice(2), url = args.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:3310", words = args.filter((a) => !a.startsWith("http"));
const out = new URL("./pictures/access/", import.meta.url).pathname; mkdirSync(out, { recursive: true });
const AXE = createRequire(createRequire(createRequire(import.meta.url).resolve("eslint-config-next")).resolve("eslint-plugin-jsx-a11y")).resolve("axe-core");
const browser = await openBrowser(), settled = await settle(browser, url), wrong = [];

const tap = (name) => (p) => p.getByRole("button", { name, exact: true }).filter({ visible: true }).first().click();
const SCREENS = [
  ["first", "/", { guest: true }], ["home", "/home"], ["home-guest", "/home", { guest: true }], ["home-food", "/home", { go: tap("Food") }], ["home-health", "/home", { go: tap("Health") }],
  ["talk", "/home", { go: tap("Talk to the coach"), wait: 1200 }], ["try", "/try", { guest: true }], ["try-coach", "/try", { guest: true, go: tap("None of these"), wait: 3500 }],
  ["danger", "/home", { go: async (p) => { await tap("Talk to the coach")(p); await p.locator("[role=dialog] input").fill("I have chest pain and I can't breathe"); await p.keyboard.press("Enter"); }, wait: 1500 }], ["setup", "/setup", { guest: true }], ["week", "/week", { go: (p) => p.locator("main li button").nth(1).click() }], ["moves", "/move", { go: (p) => p.locator("main li button").nth(2).click() }],
  ["sight", "/sight"], ["workout", "/move/now"], ["meals", "/meals"], ["meals-made", "/meals", { go: async (p) => { await tap("Make my week")(p); await p.waitForTimeout(1500); await p.locator("main ul li > button, main ol button").first().click(); } }], ["meals-list", "/meals", { go: async (p) => { await tap("Make my week")(p); const list = p.getByRole("link", { name: "Shopping list" }); if (await list.waitFor({ timeout: 4000 }).then(() => true, () => false)) await list.click(); }, wait: 2500 }], ["plate", "/plate"], ["progress", "/progress"], ["pain", "/pain"], ["calm", "/calm"], ["you", "/you"], ["doctor", "/doctor"], ["catchup", "/home?catchup"], ["catchup-type", "/home?catchup", { go: tap("Type it instead") }], ["account", "/account"], ["voice", "/account/voice"], ["evening", "/evening"], ["paper", "/you#medicines", { go: (p) => p.locator("main [aria-haspopup=dialog]:not(header *)").first().click(), wait: 1500 }], /* only where every page has it */ ["help", "/you", { go: async (p) => { const b = p.locator("header [aria-haspopup=dialog]").first(); if (await b.count()) await b.click(); } }], ["credits", "/credits"], ["features", "/features"], ["safety", "/safety"], ["privacy", "/privacy"], ["about", "/about"], ["missing", "/not-a-page"],
].filter(([name]) => !words.length || words.some((w) => name.includes(w)));

/** What the Tab key is on now. */
const focus = () => {
  const e = document.activeElement; if (!e || e === document.body || e.closest("nextjs-portal")) return null;
  const b = e.getBoundingClientRect(), t = e.closest("label") ?? e, pen = document.body.appendChild(document.createElement("i")); pen.style.color = "var(--lit)"; const lit = getComputedStyle(pen).color; pen.remove();
  // a hidden tick box shows its ring on the label around it
  const ring = [e, e.nextElementSibling, e.parentElement, t].some((x) => { if (!x) return false; const c = getComputedStyle(x); return (c.outlineStyle !== "none" && parseFloat(c.outlineWidth) > 0) || c.boxShadow !== "none"; }) || [e, e.parentElement].some((x) => { const c = getComputedStyle(x); return parseFloat(c.borderBottomWidth) > 0 && c.borderBottomColor === lit; });
  const box = t.getBoundingClientRect(), x = Math.min(innerWidth - 2, Math.max(1, box.left + box.width / 2)), y = Math.min(innerHeight - 2, Math.max(1, box.top + box.height / 2)), top = document.elementFromPoint(x, y);
  const covered = !(top && (t.contains(top) || top.contains(t))), gone = box.bottom < 2 || box.top > innerHeight - 2 || box.right < 2 || box.left > innerWidth - 2;
  return { at: ((window.seenAs ??= new WeakMap()).get(e) ?? (window.seenAs.set(e, (window.seenLast = (window.seenLast ?? 0) + 1)), window.seenLast)), what: `${e.tagName.toLowerCase()} "${(e.ariaLabel ?? e.innerText ?? "").replace(/\s+/g, " ").slice(0, 34) || e.getAttribute("placeholder") || e.name || ""}"`, ring, covered, gone, w: b.width };
};
/** Everything that can be pressed or filled in, and can be seen. */
const reachable = () => {
  const all = [...document.querySelectorAll("*")], open = document.querySelector("[role=dialog][aria-modal=true],dialog[open]");
  return all.filter((e) => e.matches("a[href],button,input,select,textarea,summary,[tabindex='0']") && !e.disabled && !e.closest("[inert],nextjs-portal,[hidden]") && e.checkVisibility({ visibilityProperty: true }) && e.tabIndex >= 0 && (!open || open.contains(e)))
    .filter((e) => !(e.type === "radio" && !e.checked)).map((e) => ({ /* the element itself, not its place: a script tag added to the page moves every place by one */ at: ((window.seenAs ??= new WeakMap()).get(e) ?? (window.seenAs.set(e, (window.seenLast = (window.seenLast ?? 0) + 1)), window.seenLast)), what: `${e.tagName.toLowerCase()} "${(e.ariaLabel ?? e.innerText ?? "").replace(/\s+/g, " ").slice(0, 34)}"` }));
};
/** Letters cut off, things that can't be scrolled to, a page wider than its window. */
const cramped = () => {
  const bad = [], page = document.scrollingElement; if (page.scrollWidth > innerWidth + 1) bad.push(`scrolls sideways, ${page.scrollWidth} px in ${innerWidth}`);
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode()); ) {
    const text = n.nodeValue.trim(), e = n.parentElement; if (!text || e.closest("script,style,.unseen,.skip,nextjs-portal,option,[inert],[aria-hidden=true]") || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
    const r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect(); if (!b.width) continue;
    let fixed = false, scroller = null;
    for (let p = e; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
      const s = getComputedStyle(p); if (s.position === "fixed") fixed = true;
      if (/auto|scroll/.test(s.overflowY) || /auto|scroll/.test(s.overflowX)) { scroller = p; break; }
      const q = p.getBoundingClientRect(); if (s.position === "absolute" && s.overflowY === "hidden" && q.width <= 2 && q.height <= 2) break; /* a name for the screen reader only, beside a sign */
      if (/hidden|clip/.test(s.overflowY)) { if (q.height > 1 && (b.bottom > q.bottom + 3 || b.top < q.top - 3)) { bad.push(`"${text.slice(0, 34)}" is cut off`); break; } }
    }
    if (!scroller && !fixed && (b.right > innerWidth + 2 || b.left < -2)) bad.push(`"${text.slice(0, 34)}" goes off the side`);
    if (fixed && !scroller && (b.bottom > innerHeight + 2 || b.top < -2)) bad.push(`"${text.slice(0, 34)}" can't be scrolled to`);
    if (scroller && scroller.clientHeight < 90 && scroller.scrollHeight > scroller.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(scroller).overflowY)) bad.push(`"${text.slice(0, 34)}" sits in a gap only ${scroller.clientHeight} px high`);
  }
  // two pieces of text on top of each other. Only what can be seen of each: a row half scrolled out of its list lies on nothing
  const clip = (e, b) => { let [l, t, r, d] = [b.left, b.top, b.right, b.bottom]; for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (s.position === "fixed") break; if (s.overflowX === "visible" && s.overflowY === "visible") continue; const q = p.getBoundingClientRect(); l = Math.max(l, q.left); t = Math.max(t, q.top); r = Math.min(r, q.right); d = Math.min(d, q.bottom); } return { left: l, top: t, right: r, bottom: d, width: r - l, height: d - t }; };
  // What lies under an open window is behind it, and what goes past under a bar that stays at the edge, and has a ground of its own, is covered and not written over. It can be scrolled out from there: the bar is the last thing on the page.
  const open = [...document.querySelectorAll("dialog[open],[role=dialog][aria-modal=true]")].at(-1), bar = (e) => { for (let p = e; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (s.position === "sticky" && (s.backgroundImage !== "none" || !/,\s*0\)|transparent/.test(s.backgroundColor))) return p; } return null; };
  const seen = [...document.querySelectorAll("h1,h2,h3,p,button,a,label,li,small")].filter((e) => (!open || open.contains(e)) && e.childElementCount === 0 && e.innerText?.trim() && e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !e.closest("nextjs-portal,.unseen,.skip,[inert]")).flatMap((e) => [...e.getClientRects()].map((b) => [e, clip(e, b)])).filter(([, b]) => b.width > 2 && b.height > 2);
  for (let i = 0; i < seen.length; i++) for (let j = i + 1; j < seen.length; j++) { const [a, p] = seen[i], [b, q] = seen[j]; if (a === b || bar(a) !== bar(b) || a.closest("[role=dialog] > :last-child") || b.closest("[role=dialog] > :last-child")) continue; /* the row on a phone held sideways goes past under its last button, and tests/sideways.mjs shows that every one can be brought out */ if ([a, b].some((e) => e.hasAttribute("data-sign")) && a.parentElement === b.parentElement && a.parentElement.scrollWidth > a.parentElement.clientWidth) continue; const w = Math.min(p.right, q.right) - Math.max(p.left, q.left), h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top); if (w > 6 && h > 8) bad.push(`"${a.innerText.slice(0, 24)}" lies on "${b.innerText.slice(0, 24)}"`); }
  return [...new Set(bad)].slice(0, 6);
};
const moving = () => document.getAnimations().filter((a) => { const t = a.effect?.getComputedTiming(); return a.playState === "running" && t && (t.iterations === Infinity || Number(t.duration) > 60) && !a.effect.target?.closest?.("nextjs-portal"); }).map((a) => `${a.effect.target?.className?.toString().slice(0, 30)} ${a.animationName ?? a.transitionProperty ?? ""}`).slice(0, 4);

async function open([name, path, { guest = false, go, wait = 700 } = {}], { size, letters, light = "dark", still = true }) {
  const phone = size[0] < 760, context = await windowFor(browser, url, { viewport: { width: size[0], height: size[1] }, storageState: guest ? undefined : settled, isMobile: phone && size[1] > size[0], hasTouch: phone, colorScheme: light, reducedMotion: still ? "reduce" : "no-preference", permissions: ["microphone"] });
  const page = await context.newPage();
  if (letters) await (await context.newCDPSession(page)).send("Page.setFontSizes", { fontSizes: { standard: letters, fixed: letters } });
  await page.goto(url + path, { waitUntil: "load" }); await page.addStyleTag({ content: "nextjs-portal{display:none!important}" }); await page.waitForTimeout(2200);
  if (go) { await go(page); await page.waitForTimeout(wait); }
  return { page, name, close: () => context.close() };
}
const LOOKS = [
  { id: "laptop", size: [1280, 800], axe: true, keys: true }, { id: "phone", size: [390, 844], axe: true, light: "light" },
  { id: "laptop-large", size: [1280, 800], letters: 32 }, { id: "phone-large", size: [390, 844], letters: 32 }, { id: "zoom-200", size: [640, 400] }, { id: "phone-side", size: [844, 390] }, { id: "zoom-400", size: [320, 256] },
];
async function look(screen, l) {
  const say = (what) => wrong.push(`${screen[0]} ${l.id}: ${what}`);
  let s; try { s = await open(screen, l); } catch (e) { return say(e.message.split("\n")[0]); }
  const { page } = s;
  try {
    await page.screenshot({ path: `${out}${screen[0]}-${l.id}.jpg`, type: "jpeg", quality: 75 });
    for (const bad of await page.evaluate(cramped)) say(bad);
    if (l.axe) {
      await page.addScriptTag({ path: AXE });
      const found = await page.evaluate(() => window.axe.run({ exclude: ["nextjs-portal"] }, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] }).then((r) => r.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ").slice(0, 200)}`)));
      found.forEach((f) => say(`axe ${f}`));
      for (const m of await page.evaluate(moving)) say(`still moves: ${m}`);
    }
    if (l.keys) {
      const want = await page.evaluate(reachable), got = new Set(); await page.evaluate(() => document.activeElement?.blur?.());
      let last = null;
      for (let i = 0; i < want.length + 12; i++) {
        // A busy machine can take longer than a moment to move on, and then one stop would be counted twice.
        await page.keyboard.press("Tab"); let f = null; for (let n = 0; n < 25; n++) { await page.waitForTimeout(40); f = await page.evaluate(focus); if (f?.at !== last) break; } last = f?.at ?? null; if (!f) continue; if (got.has(f.at)) { if (got.size >= want.length) break; continue; }
        if (f.covered || f.gone) { await page.waitForTimeout(420); f = (await page.evaluate(focus)) ?? f; }
        got.add(f.at); if (!f.ring) say(`no ring on ${f.what}`); if (f.gone) say(`out of sight: ${f.what}`); else if (f.covered) say(`covered: ${f.what}`);
      }
      const missed = want.filter((w) => !got.has(w.at)); if (missed.length) say(`the Tab key never reached ${missed.length}: ${missed.slice(0, 5).map((m) => m.what).join(", ")}`);
    }
  } catch (e) { say(`the check failed: ${e.message.split("\n")[0]}`); }
  await s.close();
}
const jobs = SCREENS.flatMap((s) => LOOKS.map((l) => () => look(s, l)));
await Promise.all(Array.from({ length: 5 }, async () => { for (let job; (job = jobs.shift()); ) await job(); }));
await browser.close();
console.log(wrong.sort().join("\n") || "Nothing wrong."); console.log(`${SCREENS.length} screens, ${LOOKS.length} ways each, pictures in ${out}`);
process.exit(wrong.length ? 1 : 0);
