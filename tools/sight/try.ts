// The counters against what the body finder saw in the films of our own drawn body. No browser is needed.
//   pnpm sight:try [movement,movement] [film] [--show] [--all]      --show prints the numbers of each second. --all looks at every film of every other movement too, and takes a few minutes. The films come from tests/films.mjs.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { alike, cardOf } from "./plan.ts";
import { picturesOf, type Seen } from "./pictures.ts";
import { Reps, shapeOf, nearSide, type Fact, type Picture, type Plan } from "../../packages/sight/src/index.ts";

const AT = new URL("../../.sight/moves/", import.meta.url).pathname, args = process.argv.slice(2), show = args.includes("--show"), every = args.includes("--all"), [only, one] = args.filter((a) => !a.startsWith("--"));
const plans = JSON.parse(readFileSync(new URL("../../content/sight/plan.json", import.meta.url), "utf8")) as Record<string, Plan>;
/** A film does its set once, or once for each leg where the card does one side and then the other. */
const film = (move: string, name: string): Seen => { const f = JSON.parse(readFileSync(`${AT}${move}/${name}.json`, "utf8")) as Seen; return { ...f, reps: f.reps * (cardOf(move).sides === "one_then_other" ? 2 : 1) }; };
function count(plan: Plan, pictures: Picture[]) { const r = new Reps(plan), facts: Fact[] = []; let f = r.fact; for (const p of pictures) { const n = r.look(p); if (n !== f) facts.push((f = n)); } return { reps: f.reps, cues: facts.flatMap((x, i) => (x.cue && x.cue !== facts[i - 1]?.cue ? [x.cue] : [])), blind: [...new Set(facts.map((x) => x.sees).filter((s) => s !== true))], ready: facts.some((x) => x.ready) }; }
let bad = 0;
for (const [move, plan] of Object.entries(plans)) {
  if (only && !only.split(",").includes(move)) continue;
  for (const from of readdirSync(AT)) for (const file of existsSync(AT + from) ? readdirSync(AT + from).filter((f) => f.endsWith(".json")) : []) {
    const name = file.slice(0, -5); if (one && !name.startsWith(one)) continue;
    // Of the other movements the first two good ones, and one from the other side.
    if (from !== move && (alike(from, move) || /* a hinge that turns into a squat is a squat */ (name === "fault_squatting" && alike("squat", move)) || !every && !/^(good_[12]|side|front|turned_away)$/.test(name))) continue;
    const f = film(from, name), pictures = picturesOf(f), got = count(plan, pictures), own = from === move, none = !own || /^(half|turned_away|no_head|far)/.test(name) || name === (plan.view === "side" ? "front" : "side"), fault = name.startsWith("fault_") ? name.slice(6) : null, named = plan.fault?.id === fault;
    const right = got.reps === (none ? 0 : f.reps) && (none || (fault && named ? got.cues.includes(fault) : fault ? true : !got.cues.length)); if (!right) bad++;
    if (!right || own) console.log(`${right ? "ok   " : "WRONG"} ${move.padEnd(15)} ${own ? name : `${from}/${name}`}`.padEnd(56), `${got.reps} of ${none ? `0 (${f.reps} in it)` : f.reps}`.padEnd(16), got.ready ? "ready" : "never ready", got.cues.join(" "), got.blind.join(" "));
    if (show && own) for (const p of pictures) if (p.points.length && Math.round(p.at / 66.7) % 4 === 0) console.log((p.at / 1000).toFixed(1).padStart(6), Object.entries(shapeOf(p, plan.view, plan.view === "front" ? "left" : nearSide(p), cardOf(move).sides !== "both")).map(([k, v]) => `${k} ${v.toFixed(0).padStart(4)}`).join("  "));
  }
}
console.log(bad ? `${bad} wrong` : "all right"); process.exit(bad ? 1 : 0);
