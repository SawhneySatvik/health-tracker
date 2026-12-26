// What the four specialists say about made-up people. Spends credits, so it runs only when named:
//   node … scripts/measure-plan.ts all          every person below, in English and Hindi
//   node … scripts/measure-plan.ts short_night en   one of them, in one language
// It stops by itself when this run has used what TAAL_SPEND allows (1 unless told otherwise).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { Small } from "../packages/rules/src/index.ts";
import { NOBODY, type Entry, type Profile } from "../packages/store/src/index.ts";
import { askOf, settle } from "../src/device/ideas.ts";
import { newWeek, type Held } from "../src/device/person.ts";
import { cards } from "../src/server/cards.ts";
import { council, sarvam, type Outside } from "../src/server/plan/council.ts";

const [who = "all", only] = process.argv.slice(2), most = Number(process.env.TAAL_SPEND ?? 1), out = sarvam({ visitor: "owner", purse: "building" }); let used = 0;
const small: Small[] = JSON.parse(readFileSync("content/food/small.json", "utf8")).ideas.map((s: Small & { suits: string[] }) => ({ ...s, food_types: s.suits }));
const DAY = "2026-12-28", NOW = new Date(`${DAY}T08:30:00+05:30`), no = [false, false, false, false, false, false, false, true];
const log = (kind: string, data: object, day = DAY, at = "T02:00:00Z") => ({ id: crypto.randomUUID(), person_id: "p", kind, data, day, happened_at: day + at, source: "tap", sure: "said", replaces: null, gone: false }) as unknown as Entry;
type Life = { setup?: Partial<Profile["setup"]>; profile?: Partial<Profile>; entries?: Entry[]; about: "day" | "week" };
const LIVES: Record<string, Life> = {
  ordinary_day: { about: "day" },
  new_week: { about: "week" },
  short_night: { about: "day", entries: [log("sleep", { hours: 4.5 })] },
  sore_knee: { about: "day", entries: [log("pain", { part: "knee", side: "left" })] },
  low_day: { about: "day", setup: { goal: "calm" }, entries: [log("mood", { is: "low" }), log("sleep", { hours: 5.5 })] },
  new_to_it: { about: "week", setup: { goal: "lose", minutes: 15, food_type: "vegan", screen: [...no.slice(0, 7), false] as never } },
  slowly_lighter: { about: "week", setup: { goal: "lose", minutes: 20 } },
  gentle_only: { about: "week", setup: { goal: "manage", screen: [false, true, ...no.slice(2)] as never } },
  hard_week: { about: "day", setup: { days: 5, minutes: 30 }, entries: ["squat", "squat", "goblet_squat", "push_up", "push_up"].map((move, n) => log("set", { move, set: n + 1, reps: 10, felt: "hard" }, "2026-12-27", `T0${n + 2}:00:00Z`)) },
};
const rows: object[] = [];
for (const [name, l] of Object.entries(LIVES)) for (const language of ["en", "hi"] as const) {
  if ((who !== "all" && who !== name) || (only && only !== language)) continue;
  const held: Held = { now: NOW, zone: "Asia/Kolkata", cards: cards(), small, entries: l.entries ?? [], profile: { ...NOBODY, birth_year: 1992, ready_at: `${l.about === "week" ? DAY : "2026-12-26"}T01:00:00Z`, ...l.profile, setup: { goal: "stronger", days: 3, minutes: 25, place: "home", kit: ["dumbbells"], food_type: "veg", screen: no as never, doctor_agreed: false, height_cm: 165, weight_kg: 62, sex: "woman", ...l.setup } } };
  const plan = newWeek({ ...held, entries: [] }, l.about === "week" ? DAY : "2026-12-26"), ask = askOf(held, plan, { seen: [] }, l.about, language), start = Date.now(), calls: object[] = [];
  // Every form as it came, so that a sentence can be read next to what was really chosen.
  const seen: Outside = { async ask(p, u) { const t = Date.now(), r = await out.ask(p, u); used += r.credits; calls.push({ who: /YOU ARE (\w+)/.exec(p.system)?.[1], round: p.messages[0].content.startsWith("The others") ? 2 : 1, ms: Date.now() - t, credits: r.credits, form: r.form }); return r; } };
  const r = await council(ask, seen).catch((e: Error) => { console.log(name, language, "failed:", e.message); return { ideas: [], credits: 0 }; }), done = settle(held, plan, r.ideas, { seen: [] });
  console.log(`\n${name} ${language}: ${Date.now() - start} ms, ${r.credits.toFixed(4)} credits, ${calls.length} answers`);
  for (const c of calls as { who: string; round: number; ms: number; form: object }[]) console.log(`   ${c.round} ${c.who} ${c.ms} ms ${JSON.stringify(c.form)}`);
  for (const i of done.ideas) console.log(` ${i.from.padEnd(6)} ${i.change.do} ${i.change.what}${i.change.to ? ` > ${i.change.to}` : ""} ${i.day.slice(8)} [${i.why}] ${i.outcome}${i.rule ? ` (${i.rule})` : ""}: ${i.words}`);
  rows.push({ name, language, ms: Date.now() - start, credits: r.credits, calls, ideas: done.ideas });
  if (used > most) { console.log(`Stopped: this run has used ${used.toFixed(2)} credits.`); break; }
}
mkdirSync(".ledger/measured", { recursive: true }); writeFileSync(`.ledger/measured/plan-${who}.json`, JSON.stringify(rows, null, 1));
console.log(`\n${used.toFixed(4)} credits in all.`);
