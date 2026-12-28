// Everything that must pass before a commit, side by side. `pnpm check`
import { spawn } from "node:child_process";

const jobs = { types: ["tsc", "--noEmit"], lint: ["eslint", ".", "--max-warnings", "0"], tests: ["vitest", "run", "--reporter=dot"], keys: ["node", "scripts/scan-keys.mjs"] };
const started = Date.now();
const run = ([name, [cmd, ...args]]) => new Promise((done) => {
  let out = "";
  const p = spawn(cmd === "node" ? cmd : `node_modules/.bin/${cmd}`, args, { env: { ...process.env, FORCE_COLOR: "0" } });
  p.stdout.on("data", (d) => (out += d)); p.stderr.on("data", (d) => (out += d));
  p.on("error", (e) => (out += e.message));
  p.on("close", (code) => { console.log(`${code ? "FAIL" : "ok  "} ${name} ${((Date.now() - started) / 1000).toFixed(1)}s`); if (code) console.log(out.trim()); done(code); });
});
const codes = await Promise.all(Object.entries(jobs).map(run));
// Not process.exit: into a pipe that would cut off the end, where the name of the failing test stands.
process.exitCode = codes.some(Boolean) ? 1 : 0;
