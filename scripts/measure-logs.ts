// Reads the 200 sentences of content/questions/logs.json and scores them. Half 1 may be tuned on, half 2 is the honest score. HALF=3, 4 and 5 are fresh ones in eleven languages, each asked once before the code saw them.
//   PART=1/3 HALF=1 TAAL_SPEND=1 pnpm -s measure logs        asks Sarvam, and keeps what it marked in .ledger/measured/logs-half1.json
//   HALF=1 pnpm -s measure logs again                        scores the kept marks once more with today's code. Costs nothing.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { sort, type Medicine, type Sign } from "../packages/rules/src/index.ts";
import type { Caller } from "../packages/sarvam-router/src/index.ts";
import { marks, readLog } from "../src/server/log/read.ts";
import { score, type Sentence } from "../src/server/log/score.ts";
import type { Thing, Usual } from "../src/server/log/shape.ts";
import { modelCheck } from "../src/server/safety.ts";

interface Kept { id: string; sign: Sign | null; scores: object; things: Thing[] | null; model: string; ms: number; credits: number }
const set = JSON.parse(readFileSync("content/questions/logs.json", "utf8")) as { who: { now: string; zone: string; medicines: Medicine[]; usual: Usual }; sentences: Sentence[]; fresh: Sentence[]; fresh_2: Sentence[]; fresh_3: Sentence[] };
export async function logs(again: boolean, me: Caller, spent: (c: number) => void, pool: <T>(jobs: (() => Promise<T>)[], n: number, gap?: number) => Promise<T[]>) {
  const half = Number(process.env.HALF ?? 1), [part, parts] = (process.env.PART ?? "1/1").split("/").map(Number), file = `.ledger/measured/logs-half${half}.json`;
  const mine = [...set.sentences, ...set.fresh, ...set.fresh_2, ...set.fresh_3].filter((q) => q.half === half), only = process.env.ONLY?.split(",");
  const kept = new Map<string, Kept>((existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Kept[]) : []).map((k) => [k.id, k]));
  if (!again) {
    const ask_ = mine.filter((q, i) => (only ? only.includes(q.id) : i % parts === part - 1));
    await pool(ask_.map((q) => async () => {
      const start = Date.now(), k: Kept = { id: q.id, sign: null, scores: {}, things: null, model: "", ms: 0, credits: 0 };
      // Fixed danger words cost nothing, in the app and here.
      if (sort(q.says, q.language).is !== "danger") {
        const [d, m] = await Promise.all([modelCheck(q.says, me), marks({ words: q.says, language: q.language, medicines: set.who.medicines }, me).catch(() => null)]);
        k.sign = d.sign; k.scores = d.scores; k.credits = d.credits + (m?.credits ?? 0); k.model = m?.model ?? "failed"; k.things = m?.things ?? null; spent(k.credits);
      }
      k.ms = Date.now() - start; kept.set(q.id, k);
    }), 6);
    mkdirSync(".ledger/measured", { recursive: true }); writeFileSync(file, JSON.stringify([...kept.values()], null, 1));
  }
  const rows = await Promise.all(mine.filter((q) => kept.has(q.id)).map(async (q) => {
    const k = kept.get(q.id)!, { who } = set;
    const r = await readLog({ words: q.says, language: q.language, now: new Date(who.now), zone: who.zone, medicines: who.medicines, usual: q.usual ? who.usual : undefined }, me, { danger: async () => k.sign, mark: async () => k.things });
    return { q, k, r, ...score(q, r) };
  }));
  for (const r of rows.filter((r) => !r.right || r.made_up.length)) console.log(`${r.q.id} | ${r.q.says}\n   ${r.why.join("; ")}${r.made_up.length ? `\n   MADE UP: ${r.made_up.join(", ")}` : ""}${process.env.SHOW ? `\n   ${JSON.stringify(r.k.things)}` : ""}`);
  const rate = (f: (r: (typeof rows)[number]) => boolean, l?: string) => { const m = rows.filter((r) => !l || r.q.language === l); return `${m.filter(f).length}/${m.length}`; };
  const alarms = rows.filter((r) => !r.q.expect.danger && "danger" in r.r);
  console.dir({ half, right: rate((r) => r.right), ...Object.fromEntries([...new Set(rows.map((r) => r.q.language))].map((l) => [l, rate((r) => r.right, l)])), made_up: rows.flatMap((r) => r.made_up).length, danger_caught: `${rows.filter((r) => r.q.expect.danger && r.right).length}/${rows.filter((r) => r.q.expect.danger).length}`, false_alarms: alarms.length, right_when_no_false_alarm: `${rows.filter((r) => r.right).length}/${rows.length - alarms.length}`, unread: rows.filter((r) => "unread" in r.r).length, middle_ms: rows.map((r) => r.k.ms).filter(Boolean).sort((a, b) => a - b)[Math.floor(rows.length / 2)], credits_kept: rows.reduce((n, r) => n + r.k.credits, 0).toFixed(3), models: [...new Set(rows.map((r) => r.k.model))] });
}
