// Looks for keys in everything git would send: the files as they are now, and every past commit. Run it before every push.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const git = (...a) => execFileSync("git", a, { encoding: "utf8", maxBuffer: 1 << 29 });
const patterns = [/\bsk_[A-Za-z0-9_-]{16,}/, /\b(gh[pousr]_|github_pat_)[A-Za-z0-9_]{20,}/, /\bAKIA[0-9A-Z]{16}\b/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /\b(API_KEY|SECRET|TOKEN|PASSWORD)\s*[=:]\s*["']?[A-Za-z0-9_\-/+]{20,}/];
// The real values too, in case one was pasted somewhere without its name. They are never printed.
const own = existsSync(".env") ? readFileSync(".env", "utf8").split("\n").map((l) => l.split("=").slice(1).join("=").trim()).filter((v) => v.length >= 12) : [];

const bad = [];
const look = (where, text) => { if (patterns.some((p) => p.test(text)) || own.some((v) => text.includes(v))) bad.push(where); };
for (const f of git("ls-files", "-z").split("\0").filter(Boolean)) {
  if (/(^|\/)\.env(\.|$)/.test(f) && !f.endsWith(".env.example")) bad.push(`${f} (an env file is tracked)`);
  if (f.startsWith("research/")) bad.push(`${f} (private notes are tracked)`);
  if (existsSync(f)) look(f, readFileSync(f, "latin1"));
}
for (const c of git("rev-list", "--all").split("\n").filter(Boolean)) look(`commit ${c.slice(0, 8)}`, git("show", "--format=%B", c));

if (bad.length) { console.error("Possible keys in:\n" + [...new Set(bad)].join("\n")); process.exit(1); }
console.log("No keys found.");
