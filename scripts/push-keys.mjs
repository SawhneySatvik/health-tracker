// Makes the keys for notifications, and the secret for the daily round, and puts them where they belong. It never shows one: only the names are said.
//   node scripts/push-keys.mjs                  into Vercel's settings, for Production. Deploy again afterwards: a version keeps the settings it was built with
//   node scripts/push-keys.mjs --local <file>   into a file on this Mac, for trying things. Only a file that git doesn't see
//   --new                                       in the place of keys that are there already. Every device then has to switch notifications on again
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { generateVAPIDKeys } from "web-push";

const args = process.argv.slice(2), again = args.includes("--new"), at = args.indexOf("--local"), local = at >= 0 ? args[at + 1] : null, root = new URL("..", import.meta.url).pathname;
const stop = (why) => { console.error(why); process.exit(1); };
if (at >= 0 && (!local || local.startsWith("--"))) stop("Say which file: --local <file>");
if (args.some((a, i) => a !== "--new" && a !== "--local" && i !== at + 1) || (at < 0 && args.some((a) => a !== "--new"))) stop("Only --new and --local <file> mean something here.");

/** Letters and digits only, because Vercel sends the last one in a header. */
const make = () => { const { publicKey, privateKey } = generateVAPIDKeys(); return { TAAL_PUSH_PUBLIC_KEY: publicKey, TAAL_PUSH_PRIVATE_KEY: privateKey, CRON_SECRET: randomBytes(32).toString("hex") }; };

if (local) {
  const file = resolve(local); if (!existsSync(dirname(file))) stop("There is no such folder.");
  if (basename(file) === ".env") stop("Not into .env. Choose another file.");
  const real = join(realpathSync(dirname(file)), basename(file)), git = (...a) => spawnSync("git", ["-C", dirname(real), ...a], { stdio: "ignore" }).status;
  if (git("rev-parse", "--show-toplevel") === 0 && git("check-ignore", "-q", real) !== 0) stop("Git would see that file, and the keys with it. Choose one it ignores, or one outside the project.");
  if (existsSync(real) && !again) stop("That file is there already. Add --new to write over it.");
  rmSync(real, { force: true }); // A file that was there keeps its old rights, so it goes first.
  const keys = make(); writeFileSync(real, Object.entries(keys).map(([k, v]) => `${k}=${v}\n`).join(""), { mode: 0o600, flag: "wx" });
  console.log(`Written, for you alone to read: ${Object.keys(keys).join(", ")}`);
} else {
  const vercel = (a, input) => spawnSync("vercel", a, { cwd: root, input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
  const list = vercel(["env", "ls", "production"]); if (list.error) stop("The program `vercel` isn't on this computer.");
  if (list.status !== 0) stop("Vercel didn't answer. Sign in with `vercel login`, and run this again.");
  const there = (name) => new RegExp(`(^|\\s)${name}(\\s|$)`, "m").test(`${list.stdout}\n${list.stderr}`), keys = make(), pair = ["TAAL_PUSH_PUBLIC_KEY", "TAAL_PUSH_PRIVATE_KEY"];
  // The two belong together. Half of a new pair and half of an old one would send nothing, and say nothing.
  if (pair.some(there) && !again) stop(`Already there: ${pair.filter(there).join(", ")}. Nothing was changed. Add --new to put new ones in their place.`);
  const wanted = [...pair, ...(there("CRON_SECRET") && !again ? [] : ["CRON_SECRET"])], done = [];
  for (const name of wanted) {
    // On its way in, never among the arguments: those can be read by any program on this computer.
    const r = vercel(["env", "add", name, "production", name === "TAAL_PUSH_PUBLIC_KEY" ? "--no-sensitive" : "--sensitive", "--yes", ...(there(name) ? ["--force"] : [])], keys[name]);
    if (r.status !== 0) stop(`Vercel didn't take ${name}.${done.length ? ` In already: ${done.join(", ")}. Run this again with --new, so that the two keys belong together.` : " Nothing was changed."}`);
    done.push(name);
  }
  console.log(`In Vercel's Production settings now: ${done.join(", ")}.${wanted.includes("CRON_SECRET") ? "" : " CRON_SECRET was there already, and stays."}\nThey count from the next deploy.`);
}
