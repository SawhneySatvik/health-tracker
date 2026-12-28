// Does a page break when its files arrive in another order? node tests/slip.mjs http://127.0.0.1:3320
// The first page fetches the rest of the code after four seconds. Here each of those files is once the last to arrive, and a new visitor taps "Try one minute" while they are coming and after. It needs a built app: the dev server joins its files differently.
import { readFileSync } from "node:fs";
import { openBrowser } from "./pictures.browser.mjs";

const url = process.argv[2] ?? "http://127.0.0.1:3320", W = JSON.parse(readFileSync("content/words/en.json", "utf8")), b = await openBrowser(), broke = [];
const visit = async (slow, wait, by = 900) => {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), p = await c.newPage(), wrong = [], late = []; let since = 0;
  p.on("pageerror", (e) => wrong.push(String(e).slice(0, 150))); p.on("console", (m) => m.type() === "error" && /module factory/.test(m.text()) && wrong.push(m.text().slice(0, 150)));
  p.on("request", (r) => { if (since && Date.now() - since > 3_000 && /_next\/static\/.*\.js/.test(r.url())) late.push(r.url()); });
  if (slow) await c.route(slow, async (r) => { await new Promise((ok) => setTimeout(ok, by)); await r.continue().catch(() => {}); });
  await c.addInitScript(() => localStorage.setItem("taal.language", "en")); await p.goto(url); since = Date.now(); let loads = 0; p.on("load", () => loads++); await p.waitForTimeout(wait);
  let ok = true; if (slow) { await p.getByRole("link", { name: W["first.try"] }).first().click(); ok = await p.getByRole("button", { name: W["try.no"], exact: true }).first().waitFor({ timeout: 10_000 }).then(() => true, () => false); }
  await c.close(); return { late: [...new Set(late)], ok, wrong, loads };
};
const { late } = await visit(null, 8_000), todo = late.flatMap((f) => [[f, 4_900], [f, 7_000]]); let n = 0; console.log(`${late.length} files come later`);
await Promise.all([0, 1, 2, 3].map(async () => { while (todo.length) { const [f, wait] = todo.shift(), r = await visit(f, wait); n++; if (!r.ok || r.wrong.length || r.loads) broke.push(`${f.split("/").pop()} last, tapped after ${wait} ms: ${r.ok ? "opened" : "never opened"}${r.loads ? ` after ${r.loads} more loads` : ""}, ${r.wrong[0] ?? "no error"}`); } }));
await b.close(); console.log(broke.length || !late.length ? `NOT  ${broke.length} of ${n} visits broke\n${broke.join("\n")}` : `ok   ${n} visits, none broke`); process.exit(broke.length || !late.length ? 1 : 0);
