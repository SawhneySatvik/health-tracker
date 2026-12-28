// Between `vercel build` and `vercel deploy --prebuilt`. Vercel's build puts every .env file it finds into every function, so a deploy from this folder would carry our keys and passwords along.
// This takes them out, and stops if a value from .env is anywhere in what would go up. It names what it finds and never shows a value.
//   node scripts/before-deploy.mjs
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";

const OUT = ".vercel/output", secret = (p) => basename(p).startsWith(".env"), stop = (why) => { console.error(`Don't deploy: ${why}`); process.exit(1); };
if (!existsSync(`${OUT}/config.json`)) stop("there is no build. Run `vercel build` first.");
const under = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? under(join(d, e.name)) : e.isFile() ? [join(d, e.name)] : []));

const files = new Set(under(OUT)); let taken = 0, functions = 0;
for (const at of [...files].filter((f) => basename(f) === ".vc-config.json")) {
  const c = JSON.parse(readFileSync(at, "utf8")), map = c.filePathMap ?? {}; functions++;
  const out = Object.keys(map).filter((k) => secret(k) || secret(map[k]));
  if (out.length) { for (const k of out) delete map[k]; taken += out.length; writeFileSync(at, JSON.stringify(c, null, 2)); }
  for (const f of Object.values(map)) files.add(f);
}
// Whoever teaches or plans at run time reads the cards and the approvals from disk.
for (const r of ["turn", "home", "line/[language]", "mcp", "buddy", "buddy/with"]) {
  const at = `${OUT}/functions/api/${r}.func/.vc-config.json`, has = existsSync(at) ? Object.keys(JSON.parse(readFileSync(at, "utf8")).filePathMap ?? {}) : [];
  if (!has.includes("content/approved.json") || !["moves", "breaths"].every((f) => has.some((k) => k.startsWith(`content/${f}/`)))) stop(`/api/${r} is missing the movement cards or the approvals.`);
}

// The camera looks for its model at our own address and nowhere else.
if (process.env.NEXT_PUBLIC_TAAL_CAMERA === "on" && !files.has(`${OUT}/static/sight/pose_landmarker_lite.task`)) stop("the camera is switched on, and its files aren't here. Run `node scripts/sight.mjs`, then build again.");

if ([...files].some(secret)) stop("a .env file is still in it.");
const values = existsSync(".env") ? readFileSync(".env", "utf8").split("\n").map((l) => /^\s*(?:export\s+)?(\w+)\s*=\s*(.*)$/.exec(l)).filter(Boolean).map((m) => [m[1], m[2].trim().replace(/^(["'])(.*)\1$/, "$2")]).filter(([, v]) => v.length >= 8) : [];
let size = 0, fixed = 0;
for (const f of files) {
  const s = statSync(f); if (!s.isFile()) continue; // a link to a package's folder
  const n = s.size; size += n; if (f.startsWith(`${OUT}/static/`)) fixed += n;
  if (/\.(mp4|mp3|avif|jpg|png|woff2|wasm|onnx)$/.test(f)) continue;
  const b = readFileSync(f), at = values.find(([, v]) => b.includes(v)); if (at) stop(`the value of ${at[0]} is in ${f}.`);
}
const lines = (l) => { const d = `${OUT}/static/lines/${l}`, all = Object.values(JSON.parse(readFileSync(`${d}/index.json`, "utf8"))); if (all.some((f) => !files.has(`${d}/${f}`))) stop(`recordings are missing in ${l}.`); return `${l} ${all.length}`; };
console.log(`${functions} functions, .env taken out of them ${taken} times, and none of its ${values.length} values is left. Recordings: ${readdirSync(`${OUT}/static/lines`).map(lines).join(", ")}.\n${files.size} files, ${(size / 1e6).toFixed(0)} MB, of which ${(fixed / 1e6).toFixed(0)} MB are files anyone can open.`);
