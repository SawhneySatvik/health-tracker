import "server-only";
import type { Language } from "@taal/cards";
import { addDays, dayOf } from "@taal/store";
import { BACK, type Why } from "@/catchup-turn.ts";
import { dishesIn } from "./dishes.ts";
import { numberAt } from "./numbers.ts";
import { parts } from "./parts.ts";
import { clocks, moment, PARTS, saysWhen, timeIn } from "./times.ts";
import { all, at, CLOCK, has, list, lists, tokens, WORDS, type List, type Span, type Token } from "./words.ts";
import DAYS from "./catchup-days.json" with { type: "json" };

/** Who speaks, when and where. */
export interface At { language: Language; now: Date; zone: string }
/** What was told about one day, ready for the log reader: read as of `now`, it lands on that day. */
export interface Told { day: string; words: string; now: Date; /** Each sentence by itself: ready to be read, and as the person said it. */ pieces: Piece[] }
export interface Piece { words: string; told: string }
/** `maybe`: the days it could be. Left out when it could be any, and empty when it is too long ago. */
export interface Unclear { why: Why; words: string; maybe?: string[] }
export interface Cut { days: Told[]; unclear: Unclear[]; /** Plans for a day to come. */ left: string[] }

const DAY = lists(WORDS.day), WEEKDAYS = DAYS.weekdays.map((w) => list(w)), AGO = list(DAYS.days_ago), TODAY_TOO = list(DAYS.today_too), NEXT = list(DAYS.next), BEFORE = list(DAYS.before), EVERY = list(DAYS.every), SOME = list(DAYS.some);
const FUTURE = list(DAYS.future), SINCE = list(DAYS.since_before), UNTIL = list(DAYS.since_after), DATE = list(DAYS.date), OF = list(DAYS.possessive), LEAD = list(DAYS.lead), TRAIL = list(DAYS.trail), EMPTY = list(DAYS.empty), LAST = list("last,previous,past,पिछले,pichle,गेल्या,গত,போன,గత,ગયા,ಕಳೆದ,കഴിഞ്ഞ,ਪਿਛਲੇ,ଗତ"), ON = list("on,on the,the");
const TIMES = [...Object.values(PARTS), ...Object.values(lists(WORDS.meal)), ...Object.values(CLOCK), ...Object.values(lists(WORDS.around)), list(WORDS.at), list(DAYS.with_a_time)];
const AND = list(WORDS.and), DID = list(WORDS.did), OWN = [...Object.values(lists(WORDS.is_about)), ...Object.values(lists(WORDS.slept)), ...Object.values(lists(WORDS.workout)), ...Object.values(lists(WORDS.mood))];
const MONTHS = Array.from({ length: 12 }, (_, m) => list([...new Set(["en", "hi", "bn", "ta", "te", "mr", "gu", "kn", "ml", "pa", "or"].flatMap((l) => (["long", "short"] as const).map((month) => new Intl.DateTimeFormat(`${l}-IN`, { month, timeZone: "UTC" }).format(Date.UTC(2026, m, 9)).replace(/[.,]/g, ""))))].join(",")));

type Found = { is: "day"; day: string; keep: boolean } | { is: "unclear"; why: Why; maybe?: string[] } | { is: "will" } | { is: "step"; by: 1 | -1 };
type Mention = Span & Found & { /** "Every day" gives way to a real day beside it. */ soft?: boolean };

/** Every place where a day is named. Phrases of more words are looked for first: "the day before yesterday" holds a yesterday. */
function mentions(t: Token[], a: At): Mention[] {
  const o = { language: a.language }, today = dayOf(a.now, a.zone), out: Mention[] = [], weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
  const free = (s: Span) => !out.some((m) => m.from < s.to && s.from < m.to), add = (s: Span, f: Found, soft?: boolean) => { if (free(s)) out.push({ ...s, ...f, ...(soft && { soft }) }); };
  const whole = { from: 0, to: t.length }, each = (l: List, f: Found, soft?: boolean) => { for (const s of all(l, t, whole, o)) add(s, f, soft); };
  const back = (n: number): Found => (n <= BACK ? { is: "day", day: addDays(today, -n), keep: false } : { is: "unclear", why: "too_old", maybe: [] });

  each(DAY.tomorrow, { is: "will" }); each(DAY.day_before, back(2)); each(DAY.last_night, { is: "day", day: addDays(today, -1), keep: true }); each(TODAY_TOO, { is: "day", day: today, keep: true });
  for (let i = 0; i < t.length; i++) {
    const n = numberAt(t, i, a.language), ago = n && Number.isInteger(n.n) && n.n >= 1 ? at(AGO, t, n.to, o) : 0;
    if (ago) { add({ from: i, to: n!.to + ago }, back(n!.n)); i = n!.to + ago - 1; continue; }
    // "The 24th", "23 December", "December 23", "24 तारीख"
    const nth = /^(\d{1,2})(?:st|nd|rd|th)$/.exec(t[i].word), date = nth ? Number(nth[1]) : t[i].n, end = i + 1, before = i > 0 && !t[i].gap;
    if (date === undefined || !Number.isInteger(date) || date < 1 || date > 31) continue;
    const after = end < t.length && !t[end].gap, of = after && at(list("of"), t, end, o) ? end + 1 : end, month = (k: number) => (k >= 0 && k < t.length ? MONTHS.findIndex((m) => at(m, t, k, o) > 0) : -1);
    const next = after ? month(of) : -1, prev = before ? month(i - 1) : -1, called = after ? at(DATE, t, end, o) : 0;
    if (next < 0 && prev < 0 && !called && !(nth && before && at(ON, t, i - 1, o))) continue;
    const m = next >= 0 ? next : prev, ago_ = Array.from({ length: 366 }, (_, k) => k).find((k) => { const d = new Date(`${addDays(today, -k)}T12:00:00Z`); return d.getUTCDate() === date && (m < 0 || d.getUTCMonth() === m); });
    add({ from: next < 0 && prev >= 0 ? i - 1 : i, to: next >= 0 ? of + 1 : end + called }, back(ago_ ?? 999));
  }
  each(EVERY, { is: "unclear", why: "every" }, true); each(NEXT, { is: "step", by: 1 }); each(BEFORE, { is: "step", by: -1 });
  WEEKDAYS.forEach((l, wd) => { for (const s of all(l, t, whole, o)) {
    const n = (weekday - wd + 7) % 7, last = s.from > 0 && at(LAST, t, s.from - 1, o) > 0;
    // On a Sunday, "on Sunday" is today or a week ago. On a Friday, so is "last Thursday". "Last Sunday" on a Sunday isn't today.
    add(s, n === 0 && last ? back(7) : n === 0 || (n === 1 && last) ? { is: "unclear", why: "which_week", maybe: [addDays(today, -n), ...(n === 0 ? [addDays(today, -7)] : [])] } : back(n));
  } });
  each(SOME, { is: "unclear", why: "some" }, true); each(DAY.too_old, { is: "unclear", why: "too_old" });
  each(DAY.yesterday, { is: "day", day: addDays(today, -1), keep: true }); each(DAY.today, { is: "day", day: today, keep: true });

  return out.sort((p, q) => p.from - q.from)
    // "Yesterday's dal" is a dish of today.
    .filter((m, _, every) => !(m.to < t.length && t[m.to].word === "s" && !t[m.to].gap) && !(m.is === "day" && every.length > 1 && m.to < t.length && at(OF, t, m.to, o)))
    .map((m): Mention => (m.from > 0 && !t[m.from].gap && at(FUTURE, t, m.from - 1, o) && m.is !== "step" ? { from: m.from, to: m.to, is: "will" }
      : (m.from > 0 && !t[m.from].gap && at(SINCE, t, m.from - 1, o)) || (m.to < t.length && !t[m.to].gap && at(UNTIL, t, m.to, o)) ? { from: m.from, to: m.to, is: "unclear", why: "range" } : m));
}

const joined = (all: string[]) => all.join(". ").replace(/\?\. /g, "? ");
/** The person's words, cut where one day ends and the next begins. A day holds until another is named. Which day it was is never guessed. */
export function cutDays(said: string, a: At): Cut {
  type Open = Unclear & { said: string[]; kept: { s: Span; lead: string }[] };
  const r = reader(said, a), days = new Map<string, Piece[]>(), unclear: Open[] = [], left: string[] = [];
  let now: { day: string } | { doubt: Open } | null = null, open: Open | null = null, title: { s: Span; time: string; used: boolean } | null = null, lead = "", last = null as Piece | null;
  const text = (s: Span) => [lead, r.text(s)].filter(Boolean).join(" ");
  const put = (day: string, s: Span, m: Mention | null, before = lead) => {
    const all = days.get(day) ?? [], on = !m && !before && !r.own(s) ? all.at(-1) : undefined; days.set(day, all);
    if (on) { on.words += `, ${r.text(s)}`; on.told += `, ${r.text(s)}`; last = on; } else all.push((last = { words: r.write(s, m, day, before), told: [before, r.text(s)].filter(Boolean).join(" ") }));
  };
  const doubt = (why: Why, words: string, maybe?: string[]) => { const u: Open = { why, words: "", said: [words], kept: [], ...(maybe && { maybe }) }; unclear.push(u); last = null; return u; };
  /** "I walked for half an hour. That was on Friday." The day comes last, and nothing else is told about it. */
  const close = () => {
    if (title && !title.used) {
      if (open && now && "day" in now) { for (const k of open.kept) put(now.day, k.s, null, k.lead); unclear.splice(unclear.indexOf(open), 1); }
      else if (!(now && "doubt" in now)) left.push(r.text(title.s));
      open = null;
    }
    title = null;
  };
  for (const { s, found } of r.pieces) {
    const m = found[0], told = r.tells(s, found);
    if (!m) {
      if (!told) {
        // "For dinner, I had two rotis" or "I had two rotis, for dinner." The comma leads on, and the full stop ends.
        if (r.when(s)) { if (r.ends(s) && last) { last.words += ` ${r.text(s)}`; last.told += ` ${r.text(s)}`; } else lead = r.lead(s); }
        continue;
      }
      if (title && !title.used) { lead = [title.time, lead].filter(Boolean).join(" "); title.used = true; }
      if (now && "day" in now) { put(now.day, s, null); open = null; }
      else if (now) { now.doubt.said.push(text(s)); open = null; }
      else { if (open) open.said.push(text(s)); else open = doubt("no_day", text(s)); open.kept.push({ s, lead }); }
      lead = ""; continue;
    }
    close();
    if (m.is === "will") { left.push(text(s)); now = open = null; lead = ""; continue; }
    const two = [...new Set(found.map((f) => (f.is === "day" ? f.day : f.is)))].length > 1;
    // "I had idli yesterday I slept badly": which side of the word does the day belong to?
    const split: boolean = Boolean(m.is === "day" && now && "day" in now && now.day !== m.day && r.verbs({ from: s.from, to: m.from }) && r.verbs({ from: m.to, to: s.to }));
    if (two || split) { const maybe = [...new Set([...(split && now && "day" in now ? [now.day] : []), ...found.flatMap((f) => (f.is === "day" ? [f.day] : f.is === "unclear" ? f.maybe ?? [] : []))])].sort(); now = { doubt: doubt("two_days", text(s), maybe) }; open = null; lead = ""; continue; }
    const base: string | null = now && "day" in now ? now.day : null, day: string | null = m.is === "day" ? m.day : m.is === "step" && base && addDays(base, m.by) <= r.today ? addDays(base, m.by) : null;
    if (day) { now = { day }; if (told) { put(day, s, m); open = null; lead = ""; } else title = { s, time: r.time(s, m), used: false }; continue; }
    // A day that isn't clear, said last, is asked about together with what it was about.
    const why = m.is === "unclear" ? m.why : "some", maybe = m.is === "unclear" ? m.maybe : undefined;
    if (!told && open) { open.why = why; if (maybe) open.maybe = maybe; open.said.push(r.text(s)); now = { doubt: open }; open = null; continue; }
    now = { doubt: doubt(why, text(s), maybe) }; open = null; lead = "";
  }
  close();
  return {
    days: [...days].filter(([, p]) => p.length).sort(([p], [q]) => p.localeCompare(q)).map(([day, pieces]) => ({ day, words: joined(pieces.map((p) => p.words)), pieces, now: asOf(day, a) })),
    unclear: unclear.map(({ said, kept: _, words: __, ...u }) => ({ ...u, words: joined(said) })), left,
  };
}
/** Words whose day the person has just chosen. Whatever day they named in them, it is this one. */
export function forDay(said: string, day: string, a: At): Told {
  const r = reader(said, a), pieces: Piece[] = []; let lead = "";
  for (const { s, found } of r.pieces) {
    const m = found[0] ?? null, before = lead;
    if (!r.tells(s, found)) { if (m ? r.time(s, m) : r.when(s)) lead = [lead, m ? r.time(s, m) : r.lead(s)].filter(Boolean).join(" "); continue; }
    lead = ""; const on = !m && !before && !r.own(s) ? pieces.at(-1) : undefined;
    if (on) { on.words += `, ${r.text(s)}`; on.told += `, ${r.text(s)}`; } else pieces.push({ words: r.write(s, m, day, before, found), told: [before, r.text(s)].filter(Boolean).join(" ") });
  }
  return { day, now: asOf(day, a), words: joined(pieces.map((p) => p.words)), pieces };
}
/** Late on the day after, so that "yesterday" is that day. Today and yesterday are read as of now. */
const asOf = (day: string, a: At) => (day >= addDays(dayOf(a.now, a.zone), -1) ? a.now : moment(addDays(day, 1), 23 * 60, a.zone));

function reader(said: string, a: At) {
  // Longer than one sign, so the places of the words would no longer fit.
  const text = said.replace(/½/g, " 1/2").replace(/¼/g, " 1/4").replace(/¾/g, " 3/4"), t = tokens(text), o = { language: a.language }, today = dayOf(a.now, a.zone), every = mentions(t, a);
  const SMALL = [LEAD, TRAIL, EMPTY, AND, ...TIMES];
  const run = (l: List, i: number, end: number) => { let k = i; for (let n = 1; n && k < end; k += n) n = at(l, t, k, o, end); return Math.min(k, end); };
  /** Where the small words before a day begin: "and then on last" Friday. */
  const start = (m: Span, from: number) => { let k = m.from; while (k > from && at(LEAD, t, k - 1, o, k)) k--; return k; };
  const whole = (s: Span) => (s.to > s.from ? text.slice(t[s.from].from, t[s.to - 1].to) + (t[s.to - 1].asks && (s.to === t.length || t[s.to].gap) ? "?" : "") : "");
  /** A clause is cut again where it names more than one day and each stands before what it is about. */
  const pieces = parts(t, a.language).flatMap(({ from, to }): { s: Span; found: Mention[] }[] => {
    const inside = every.filter((m) => m.from >= from && m.to <= to), hard = inside.filter((m) => !m.soft), found = hard.length ? hard : inside.slice(0, 1);
    if (found.length < 2 || start(found[0], from) > from) return [{ s: { from, to }, found }];
    const cuts = found.map((m, k) => (k ? start(m, found[k - 1].to) : from)), out = found.map((m, k) => ({ s: { from: cuts[k], to: cuts[k + 1] ?? to }, found: [m] }));
    return out.every((p) => tells(p.s, p.found)) ? out : [{ s: { from, to }, found }];
  });
  /** Something is told here, besides the day and the time. */
  function tells(s: Span, found: Span[]): boolean {
    for (let i = s.from; i < s.to; ) {
      const m = found.find((f) => i >= f.from && i < f.to), hour = clocks(t, s, a.language).find((c) => c.span.from === i), n = m ? m.to - i : hour ? hour.span.to - i : Math.max(0, ...SMALL.map((l) => at(l, t, i, o, s.to))); if (!n) return true; i += n;
    }
    return false;
  }
  /** "Dal and rice", after "for dinner I had two rotis", shares its time. A clause with a verb, a time or a reading of its own needs its day said. */
  const own = (s: Span) => {
    if (saysWhen(timeIn(t, s, a.language)) || OWN.some((l) => has(l, t, s, o))) return true;
    const drink = at(AND, t, s.from, o) > 0 && dishesIn(t, s, a.language).found.length > 0 && dishesIn(t, s, a.language).found.every((f) => /glass|cup/.test(f.dish.measure));
    return has(DID, t, s, o) && !drink;
  };
  const when = (s: Span) => s.to > s.from && saysWhen(timeIn(t, s, a.language));
  /** "And for dinner" without the "and". */
  const lead = (s: Span) => whole({ from: s.from + Math.min(at(AND, t, s.from, o), s.to - s.from - 1), to: s.to });
  /** The clause as the log reader should hear it: any other day becomes "yesterday", which it knows in every language. `before` is a time that was said ahead of it. */
  function write(s: Span, m: Mention | null, day: string, before = "", found: Mention[] = m ? [m] : []): string {
    const word = day === today ? "today" : "yesterday";
    if (!m) return before || own(s) ? [word, before, whole(s)].filter(Boolean).join(" ") : whole(s);
    const keep = m.is === "day" && m.keep && m.day === day, from = start(m, s.from), to = keep ? m.to : run(TRAIL, m.to, s.to), tail = found.slice(1).reduce((i, f) => (f.from <= run(LEAD, i, s.to) ? run(TRAIL, f.to, s.to) : i), to);
    return [whole({ from: s.from, to: from }).replace(/\?$/, ""), keep ? text.slice(t[m.from].from, t[m.to - 1].to) : word, before, whole({ from: tail, to: s.to })].filter(Boolean).join(" ") + (tail === s.to && t[s.to - 1].asks ? "?" : "");
  }
  /** "Friday night, I had two rotis", "for dinner on Friday, I had two rotis": the time goes with the rotis, and the day has been read. */
  const time = (s: Span, m: Span) => [{ from: s.from, to: start(m, s.from) }, { from: run(TRAIL, m.to, s.to), to: s.to }].filter(when).map(whole).join(" ");
  /** A full stop follows, or nothing does. */
  const ends = (s: Span) => s.to >= t.length || /[.!?।|\n]/.test(text.slice(t[s.to - 1].to, t[s.to].from));
  return { pieces, today, text: whole, tells, write, own, when, lead, time, ends, verbs: (s: Span) => s.to > s.from && (has(DID, t, s, o) || OWN.some((l) => has(l, t, s, o))) };
}
