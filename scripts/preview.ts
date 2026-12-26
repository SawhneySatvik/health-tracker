// Makes the public preview: this same app with most of its doors closed. What is closed is taken out, not only hidden.
//   pnpm run preview            writes the folder .preview from the files as they are now
//   pnpm run preview --talk     the same, with live talk. Only once the limits live in a database
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { linesFor, toRecord } from "../src/coach/lines.ts";
import { rowOf } from "../packages/rules/src/index.ts";
import { TAUGHT } from "../src/screens/shell/languages.ts";
import { OPEN_MOVES } from "../src/screens/shell/preview.ts";
import { card } from "../src/server/cards.ts";

const root = join(import.meta.dirname, ".."), out = join(root, ".preview"), talk = process.argv.includes("--talk"), moves: readonly string[] = OPEN_MOVES;
const OPEN = ["", "try", "try/[move]", "move", "credits", "film"], GONE = ["parts"];
const LEFT_BEHIND = /^(docs|tests|tools|supabase|\.github|content\/(questions|food))\/|^(DECISION|README)\.md$|\.test\.tsx?$|^packages\/[^/]+\/test\/|^scripts\/(?!vad\.mjs)/;
/** The only words that go along. Any other key isn't there at all, so its name tells nothing either. */
const WORDS = /^(app|coach|credits|kit|preview|try)\.|^soon\.(locked|missing|broken|moves)|^state\.(try_again|stuck)$|^first\.(squat\.title|try|watch|scenes|ask\.(title|you|coach)|mind\.(in|hold|out|rest|count)|state\.)|^move\.(all|hold|seconds|needs|side\.)/;
/** What the coach says only in places that are closed. */
const UNSAID = /^(calm_|noted_)/;

rmSync(out, { recursive: true, force: true });
const files = execFileSync("git", ["ls-files", "-co", "--exclude-standard"], { cwd: root, encoding: "utf8" }).split("\n").filter((f) => f && !LEFT_BEHIND.test(f) && existsSync(join(root, f)));
for (const f of files) { mkdirSync(dirname(join(out, f)), { recursive: true }); cpSync(join(root, f), join(out, f)); }
const at = (f: string) => join(out, f), read = (f: string) => readFileSync(at(f), "utf8"), write = (f: string, text: string) => writeFileSync(at(f), text);
const swap = (f: string, from: string, to: string) => { const s = read(f); if (s.split(from).length !== 2) throw new Error(`${f}: "${from}" is not there once`); write(f, s.replace(from, to)); };
const json = (f: string, change: (all: Record<string, never>) => unknown) => write(f, JSON.stringify(change(JSON.parse(read(f))), null, 1));
const only = <T,>(all: Record<string, T>, keep: (key: string) => boolean) => Object.fromEntries(Object.entries(all).filter(([k]) => keep(k)));

swap("src/screens/shell/preview.ts", "PREVIEW: boolean = false", "PREVIEW = true");
swap("src/screens/shell/preview.ts", "TALK: boolean = true", `TALK: boolean = ${talk}`);
for (const f of files.filter((x) => /\.open\.tsx?$/.test(x))) { if (!(talk && f === "src/coach/ask.open.ts")) write(f.replace(".open.", "."), read(f)); rmSync(at(f)); }
// The same code is checked in full before this. Here some words are missing on purpose, and only closed pages ask for them.
swap("next.config.ts", "  poweredByHeader: false,", "  poweredByHeader: false,\n  typescript: { ignoreBuildErrors: true },");

// Pages, and what they ask our server
const under = (dir: string, name: string) => (readdirSync(at(dir), { recursive: true }) as string[]).filter((f) => f === name || f.endsWith(`/${name}`)).map((f) => f.slice(0, -name.length).replace(/\/$/, ""));
let closed = 0;
for (const page of under("src/app", "page.tsx")) {
  if (OPEN.includes(page)) continue;
  if (GONE.includes(page.split("/")[0])) { rmSync(at(`src/app/${page}`), { recursive: true, force: true }); continue; }
  write(`src/app/${page}/page.tsx`, `import { Soon } from "@/screens/soon/Soon";\n\nexport const metadata = { title: "Unlocking soon" };\nexport default function Page() { return <Soon page="locked" />; }\n`); closed++;
}
for (const route of under("src/app/api", "route.ts")) if (!(talk && route === "turn") && !route.startsWith("lesson/")) rmSync(at(`src/app/api/${route}`), { recursive: true, force: true });

// Movements: only the open ones, with their approvals
for (const dir of ["content/moves", "content/breaths"]) for (const f of readdirSync(at(dir))) if (!moves.includes(f.split(".")[0])) rmSync(at(`${dir}/${f}`));
json("content/medicines/table.json", (all) => ({ ...all, medicines: [] }));
json("content/approved.json", (all) => only(all, (id) => moves.includes(id)));
write("packages/rules/src/library.ts", read("packages/rules/src/library.ts").replace(/\b([a-z_]+): (row|hold)\("[a-z]+", \d, \[\d+, \d+\]\),? ?/g, (all, id: string) => (moves.includes(id) ? all : "")));

// Words, and the coach's recorded lines
for (const l of TAUGHT) {
  json(`content/words/${l}.json`, (all) => ({ ...only(all, (k) => WORDS.test(k)), "app.about": all["preview.squat.text"] }));
  const unsaid = new Set<string>();
  json(`content/words/lines.${l}.json`, (all: Record<string, never>) => { const say = all.say as Record<string, string>; for (const k in say) if (UNSAID.test(k)) unsaid.add(say[k]); return { ...all, setup: {}, say: only(say, (k) => !UNSAID.test(k)) }; });
  const cards = moves.map((id) => card(id, l)!), part = (id: string) => { const long = rowOf(id)?.seconds?.[0]; return { sets: 1, ...(long ? { seconds: long } : { reps: 5 }) }; };
  const said = new Set([...toRecord(cards, l, 5), ...cards.flatMap((c) => linesFor(c, part(c.id), l))].filter((w) => !unsaid.has(w)));
  json(`public/lines/${l}/index.json`, (all) => only(all, (w) => said.has(w)));
  const kept = new Set(Object.values(JSON.parse(read(`public/lines/${l}/index.json`)) as Record<string, string>));
  for (const f of readdirSync(at(`public/lines/${l}`))) if (f.endsWith(".mp3") && !kept.has(f)) rmSync(at(`public/lines/${l}/${f}`));
}
for (const f of ["thali-day.avif", "thali-night.avif", "reeds-day.avif", "reeds-night.avif", "reeds-day.mp4", "reeds-night.mp4"]) rmSync(at(`public/places/${f}`), { force: true });
if (existsSync(join(root, ".vercel/project.json"))) { mkdirSync(at(".vercel"), { recursive: true }); cpSync(join(root, ".vercel/project.json"), at(".vercel/project.json")); }
execFileSync("pnpm", ["install", "--offline", "--frozen-lockfile", "--silent"], { cwd: out, stdio: "inherit" });

const size = (dir: string): number => readdirSync(dir, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() && e.name !== "node_modules" ? size(join(dir, e.name)) : e.isFile() ? statSync(join(dir, e.name)).size : 0), 0);
console.log(`.preview: ${moves.length} movements, ${closed} pages that say "unlocking soon", talking ${talk ? "on" : "off"}, ${(size(out) / 1e6).toFixed(1)} MB`);
