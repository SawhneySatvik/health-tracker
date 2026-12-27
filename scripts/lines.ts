// Records the coach's own lines once, so that teaching and counting need no network. Spends credits, so it runs only when named:
//   node … scripts/lines.ts count en hi     what it would cost, and nothing else
//   node … scripts/lines.ts make en hi      records what is missing, stops at TAAL_SPEND credits (10 unless told otherwise)
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { linesFor, taught, toRecord, type Taught } from "../src/coach/lines.ts";
import { rowOf } from "../packages/rules/src/index.ts";
import { OPEN_MOVES } from "../src/screens/shell/preview.ts";
import { card } from "../src/server/cards.ts";
import { BACKUP, VOICE } from "../src/server/coach/voices.ts";
import { router } from "../src/server/router.ts";
import type { Language } from "../packages/cards/src/index.ts";

const [what, ...rest] = process.argv.slice(2), most = Number(process.env.TAAL_SPEND ?? 10), MOVES = (process.env.TAAL_MOVES ?? ["sit_to_stand", ...OPEN_MOVES].join(",")).split(","), REPS = 5;
let used = 0;
console.log = ((say) => (...a: unknown[]) => { if (!String(a[0]).startsWith("{")) say(...a); })(console.log);
/** No silence before the first sound, so a count lands on its beat, and small enough for a phone. */
const tidy = (sound: Buffer) => execFileSync("ffmpeg", ["-v", "error", "-i", "pipe:0", "-af", "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.02,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.08,areverse", "-ac", "1", "-ar", "24000", "-b:a", "56k", "-f", "mp3", "pipe:1"], { input: sound, maxBuffer: 1e8 });
for (const l of rest.filter((x) => taught(x as Language)) as Taught[]) {
  const dir = `public/lines/${l}`, index = `${dir}/index.json`, kept: Record<string, string> = existsSync(index) ? JSON.parse(readFileSync(index, "utf8")) : {};
  const cards = MOVES.map((id) => card(id, l)!), lesson = (id: string) => { const long = rowOf(id)?.seconds?.[0]; return { sets: 1, ...(long ? { seconds: long } : { reps: REPS }) }; };
  const all = [...new Set([...toRecord(cards, l, REPS), ...cards.flatMap((c) => linesFor(c, lesson(c.id), l))])], name = (w: string) => `${createHash("sha256").update(`${VOICE[l]}:${w}`).digest("hex").slice(0, 12)}.mp3`;
  const missing = all.filter((w) => kept[w] !== name(w) || !existsSync(`${dir}/${name(w)}`)), size = missing.join("").length;
  console.log(`${l}: ${all.length} lines, ${missing.length} to record, ${size} characters, about ${(size * 0.002).toFixed(2)} credits`);
  if (what !== "make") continue;
  mkdirSync(dir, { recursive: true });
  // Asked about some movements only, it leaves what the others have.
  const stay = process.env.TAAL_MOVES ? [...new Set([...Object.keys(kept), ...all])] : all;
  const save = () => writeFileSync(index, JSON.stringify(Object.fromEntries(stay.filter((w) => kept[w]).map((w) => [w, kept[w]])), null, 1));
  // Four at a time: quick, and well under the limit.
  const queue = [...missing];
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let w = queue.shift(); w !== undefined; w = queue.shift()) {
      if (used > most) return;
      const { value, trace } = await router().speak(w, { visitor: "owner", purse: "building" }, { language: l, voice: VOICE[l], backup: BACKUP });
      if (trace.fallback || trace.sample) { console.log(`Not kept: another voice answered for "${w.slice(0, 40)}"`); continue; }
      used += trace.credits; writeFileSync(`${dir}/${name(w)}`, tidy(Buffer.from(value.base64, "base64"))); kept[w] = name(w);
      // Kept after each one, so that a stop halfway never means paying twice.
      save();
    }
  }));
  save();
  // What a phone keeps for when there is no signal: only the movements anyone can open, or it would be six times as much.
  const open = ["sit_to_stand", ...OPEN_MOVES].map((id) => card(id, l)!), first = new Set([...toRecord(open, l, REPS), ...open.flatMap((c) => linesFor(c, lesson(c.id), l))]);
  writeFileSync(`${dir}/first.json`, JSON.stringify([...first].filter((w) => kept[w]).map((w) => kept[w]), null, 1));
  // Recordings of lines that were reworded are of no more use.
  const wanted = new Set(Object.values(JSON.parse(readFileSync(index, "utf8")) as Record<string, string>));
  for (const f of readdirSync(dir)) if (f.endsWith(".mp3") && !wanted.has(f)) rmSync(`${dir}/${f}`);
}
if (what === "make") console.log(`Used ${used.toFixed(2)} credits.`);
