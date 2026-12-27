// A plan made in English, with movements another language has no words for yet. Then the language is changed: nothing may vanish, break or stand there in English.
//   VERCEL=1 pnpm build, then: node tests/switch.mjs [http://127.0.0.1:3320] [te bn ta]     costs nothing
import { readdirSync, readFileSync } from "node:fs";
import { openBrowser, settle, windowFor } from "./pictures.browser.mjs";

const url = process.argv[2] ?? "http://127.0.0.1:3320", want = process.argv.slice(3), langs = want.length ? want : ["te", "bn", "mr", "ta", "gu", "kn", "od", "ml"], browser = await openBrowser(); let missed = 0;
const all = readdirSync("content/moves").filter((f) => /^[a-z0-9_]+\.yaml$/.test(f)).map((f) => f.slice(0, -5)), have = (l) => new Set(readdirSync("content/moves").filter((f) => f.endsWith(`.${l}.yaml`)).map((f) => f.split(".")[0]));
const names = Object.fromEntries(all.map((id) => [id, /en: *([^,}]+)/.exec(readFileSync(`content/moves/${id}.yaml`, "utf8"))[1].trim()]));
const OURS = /Taal|Sarvam|Google|Supabase|WhatsApp|English/g;
const state = await settle(browser, url);

await Promise.all(langs.map(async (l) => {
  const say = [], check = (what, held, seen = "") => { if (!held) missed++; say.push(`  ${held ? "yes" : "NO "}  ${l}: ${what}${held ? "" : `\n         saw: ${String(seen).slice(0, 400)}`}`); };
  const c = await windowFor(browser, url, { storageState: state, viewport: { width: 390, height: 844 } }), p = await c.newPage(), broke = []; p.on("pageerror", (e) => broke.push(e.message));
  const mine = have(l), gone = ["arnold_press", "front_raise"].filter((id) => !mine.has(id));
  if (!gone.length) { say.push(`  yes  ${l}: has words for every movement, so there is nothing to swap`); console.log(say.join("\n")); return c.close(); }
  // The first two movements still to come become new ones.
  await p.goto(`${url}/credits`);
  const plan = (change) => p.evaluate((ids) => new Promise((ok, no) => { const r = indexedDB.open("taal"); r.onerror = () => no(r.error); r.onsuccess = () => { const t = r.result.transaction("plan", "readwrite"), s = t.objectStore("plan"), q = s.getAll(); let out = [];
    q.onsuccess = () => { out = q.result.toSorted((a, b) => a.day.localeCompare(b.day)); if (ids) { const first = out.filter((i) => i.kind === "move").slice(0, ids.length); first.forEach((i, n) => { i.what = `${ids[n]} 2x8`; s.put(i); }); } }; t.oncomplete = () => { r.result.close(); ok(out); }; }; }), change);
  const before = await plan(gone); await p.evaluate((x) => localStorage.setItem("taal.language", x), l);
  const latin = async (at) => { await p.goto(url + at); await p.waitForTimeout(3500); const t = await p.locator("body").innerText(), left = [...new Set(t.replace(OURS, "").match(/\b[A-Za-z][a-z]{3,}\b/g) ?? [])]; return { t, left, named: all.filter((id) => !mine.has(id) && (t.toLowerCase().includes(names[id].toLowerCase()) || t.includes(id.replaceAll("_", " ")))) }; };
  for (const at of ["/home", "/week", "/move/now", "/move", "/progress"]) { const { t, left, named } = await latin(at); check(`${at} is all in the language`, t.length > 60 && !left.length && !named.length, `${left.join(" ")} | ${named.join(" ")} | ${t.replace(/\n+/g, " / ").slice(0, 200)}`); }
  const after = await plan(null), moves = (x) => x.filter((i) => i.kind === "move"), day = moves(before)[0].day;
  check("the plan has as many movements as before, all with words", moves(after).length === moves(before).length && moves(after).every((i) => mine.has(i.what.split(" ")[0])), moves(after).map((i) => i.what).join(", "));
  check("what was there and has words stayed", moves(before).filter((i) => mine.has(i.what.split(" ")[0])).every((i) => moves(after).some((j) => j.id === i.id && j.what === i.what)));
  say.push(`       ${l}: ${day}: ${moves(before).filter((i) => i.day === day).map((i) => i.what).join(", ")}  ->  ${moves(after).filter((i) => i.day === day).map((i) => i.what).join(", ")}`);
  // A link to one of them, from an English friend.
  const link = await latin(`/move/now?do=${gone[0]}`); check("a link to one without words gives something whole", link.t.length > 60 && !link.left.length && !link.named.length, link.t.replace(/\n+/g, " / ").slice(0, 300));
  check("no script failed", !broke.length, broke.join(" | "));
  await c.close(); console.log(say.join("\n"));
}));
await browser.close(); console.log(missed ? `\n${missed} things did not hold.` : "\nEverything held."); process.exit(missed ? 1 : 0);
