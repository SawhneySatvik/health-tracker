// Bundles the picture page, opens it in a browser with no window, and saves what it draws.
import { spawn } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const vitePath = createRequire(realpathSync(join(ROOT, "node_modules/vitest/package.json"))).resolve("vite");

async function bundle(to) {
  const { build } = await import(pathToFileURL(vitePath.replace(/index\.cjs$/, "dist/node/index.js")).href);
  await build({ configFile: false, root: ROOT, logLevel: "error", build: { outDir: to, emptyOutDir: false, minify: false, lib: { entry: join(ROOT, "tools/body/page.ts"), formats: ["es"], fileName: () => "page.js" } } });
  for (const f of ["person.bin", "person.json"]) copyFileSync(join(ROOT, "public/body", f), join(to, f));
  writeFileSync(join(to, "index.html"), `<!doctype html><meta charset="utf-8"><script type="module" src="page.js"></script>`);
}
const serve = (dir) => new Promise((ok) => { const s = createServer(async (q, r) => { try { const name = q.url === "/" ? "index.html" : q.url.slice(1).replace(/[^\w.]/g, ""); r.setHeader("content-type", name.endsWith(".js") ? "text/javascript" : name.endsWith(".html") ? "text/html" : "application/octet-stream"); r.end(await readFile(join(dir, name))); } catch { r.statusCode = 404; r.end(); } }).listen(0, "127.0.0.1", () => ok(s)); });

function browser() {
  const cache = join(homedir(), "Library/Caches/ms-playwright"), found = readdirSync(cache).find((d) => d.startsWith("chromium_headless_shell"));
  return join(cache, found, readdirSync(join(cache, found)).find((d) => d.startsWith("chrome")), "chrome-headless-shell");
}

/** `jobs` is a list of { file, spec }, or { run } to evaluate something and print it. */
export async function shoot(jobs) {
  const dir = mkdtempSync(join(tmpdir(), "body-"));
  let page, server;
  try {
    await bundle(dir); server = await serve(dir);
    page = spawn(browser(), ["--headless", "--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--remote-debugging-port=0", `--user-data-dir=${join(dir, "profile")}`, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
    const address = await new Promise((ok) => { let b = ""; page.stderr.on("data", (d) => { b += d; const m = b.match(/ws:\/\/\S+/); if (m) ok(m[0]); }); });
    const tab = (await (await fetch(`http://127.0.0.1:${new URL(address).port}/json`)).json()).find((t) => t.type === "page");
    const line = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((ok) => (line.onopen = ok));
    let id = 0; const waiting = new Map();
    line.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) return waiting.get(m.id)(m.result ?? m.error); if (m.method === "Runtime.exceptionThrown") console.error(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text); if (m.method === "Runtime.consoleAPICalled") console.log(...m.params.args.map((a) => a.value ?? a.description)); };
    const ask = (method, params = {}) => new Promise((ok) => { waiting.set(++id, ok); line.send(JSON.stringify({ id, method, params })); });
    const run = async (expression) => { const r = await ask("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result?.value; };
    await ask("Runtime.enable"); await ask("Page.enable"); await ask("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/` });
    for (let i = 0; i < 100 && !(await run("typeof load === 'function'")); i++) await new Promise((ok) => setTimeout(ok, 50));
    await run("load()");
    for (const j of jobs) {
      if (j.run) { console.log(await run(j.run)); continue; }
      const url = await run(`draw(${JSON.stringify(j.spec)})`);
      mkdirSync(dirname(j.file), { recursive: true }); writeFileSync(j.file, Buffer.from(url.split(",")[1], "base64")); console.log(j.file);
    }
    line.close();
  } finally { page?.kill(); server?.close(); await new Promise((ok) => setTimeout(ok, 300)); rmSync(dir, { recursive: true, force: true }); }
}
