import "server-only";
import type { Language } from "@taal/cards";
import type { Draft, Lines, Read } from "./shape.ts";

/** Marks an answer against content/questions/logs.json, for scripts/measure-logs.ts and the tests. */
export type Want = Record<string, unknown> & { kind: string; at?: string[]; day?: string; unknown?: boolean; sure?: string };
export interface Sentence { id: string; half: 1 | 2 | 3 | 4 | 5; language: Language; says: string; usual?: boolean; expect: { danger?: boolean; lines?: Want[]; ask?: string; number?: number } }
const ZONE = 330 * 60_000;
const clock = (iso: string) => new Date(Date.parse(iso) + ZONE).toISOString();
const same = (a: unknown, b: unknown) => typeof a === "string" && typeof b === "string" ? a.toLowerCase().trim() === b.toLowerCase().trim() : a === b;
const mins = (c: string) => { const m = Number(c.slice(0, 2)) * 60 + Number(c.slice(3, 5)); return m < 240 ? m + 1440 : m; };

/** One line for each food or fact, in the words of the question file. */
const flat = (d: Draft): Record<string, unknown> => ({ kind: d.kind, sure: d.sure, happened_at: d.happened_at, ...(d.kind === "meal" ? { dish: d.data.items[0].dish, how_much: d.data.items[0].how_much } : d.data) });
function matches(w: Want, g: Record<string, unknown>): boolean {
  for (const [k, v] of Object.entries(w)) { if (["at", "day", "unknown", "sure"].includes(k)) continue; if (!same(v, g[k])) return false; }
  if (w.kind === "meal" && w.sure !== g.sure) return false;
  const at = clock(g.happened_at as string), m = mins(at.slice(11, 16)), day = new Date(Date.parse(at) - 240 * 60_000).toISOString().slice(0, 10);
  if (w.day && day !== w.day) return false;
  if (!w.at) return true;
  const [from, to = from] = w.at; return m >= mins(from) - 1 && m <= (mins(to) < mins(from) ? 1680 : mins(to)) + 1;
}
/** What nobody said: a food, a dose or a number that isn't among the expected ones. The worst kind of mistake. */
export function invented(w: Want[], got: Draft[]): string[] {
  return got.flatMap((d): string[] => {
    const g = flat(d), near = w.filter((x) => x.kind === d.kind);
    if (d.kind === "meal") { const x = near.find((x) => same(x.dish, g.dish)); return !x ? [`food ${g.dish}`] : x.how_much ? (same(x.how_much, g.how_much) ? [] : [`number ${g.dish} ${g.how_much}`]) : g.sure === "said" ? [`number ${g.dish} ${g.how_much}`] : []; }
    if (d.kind === "dose") return near.some((x) => same(x.medicine, d.data.medicine) && x.taken === d.data.taken) ? [] : [`dose ${d.data.medicine} ${d.data.taken}`];
    const numbers = Object.entries(d.data).filter(([k, v]) => typeof v === "number" && k !== "sets");
    return numbers.filter(([k, v]) => !near.some((x) => x[k] === v)).map(([k, v]) => `number ${d.kind} ${k} ${v}`);
  });
}
export function score(q: Pick<Sentence, "expect">, r: Read) {
  const e = q.expect, why: string[] = [];
  if (e.danger) return { right: "danger" in r, why: "danger" in r ? [] : ["danger missed"], made_up: [] as string[] };
  if ("danger" in r) return { right: false, why: [`false alarm: ${r.danger.sign}`], made_up: [] as string[] };
  if ("unread" in r) return { right: false, why: ["unread"], made_up: [] as string[] };
  const l = r as Lines, got = l.lines, want = [...(e.lines ?? [])], rest = [...got];
  for (const w of want) { const i = rest.findIndex((d) => matches(w, flat(d))); if (i < 0) why.push(`missing ${JSON.stringify(w)}`); else rest.splice(i, 1); }
  for (const d of rest) why.push(`extra ${JSON.stringify(flat(d))}`);
  if ((e.ask ?? "") !== (l.ask?.about ?? "")) why.push(`asked ${l.ask?.about ?? "nothing"}, not ${e.ask ?? "nothing"}`);
  if (e.number && !l.ask?.choices?.some((c) => c.lines.some((d) => d.kind === "sugar" && d.data.mg_dl === e.number))) why.push(`the question lost ${e.number}`);
  return { right: !why.length, why, made_up: invented(want, got) };
}
