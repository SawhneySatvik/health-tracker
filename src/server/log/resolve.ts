import "server-only";
import { DATA, dayOf, addDays, type DataOf } from "@taal/store";
import { DISH, dishesIn, item, together, trimmed, unknown, type Found } from "./dishes.ts";
import { whichMedicine } from "./medicines.ts";
import { amountAt, amountsIn, lengths, numbersIn, type Amount, type Num } from "./numbers.ts";
import { partOf, parts, type Part } from "./parts.ts";
import type { Ask, Asked, Draft, Lines, Logged, Thing } from "./shape.ts";
import { clocks, moment, nightOf, saysWhen, slotOf, timeIn, USUAL_MEALS, when, type Clock, type Said, type When } from "./times.ts";
import { all, at, CLOCK, has, inside, list, lists, places, said, tokens, UNITS, WORDS, which, type Span } from "./words.ts";

const ABOUT = lists(WORDS.is_about), MOOD = lists(WORDS.mood), SLEPT = lists(WORDS.slept), BODY = lists(WORDS.part_of_body), SIDE = lists(WORDS.side), WORKOUT = lists(WORDS.workout), SUGAR = lists(WORDS.sugar_when);
const OF = list(WORDS.of), USUAL = list(WORDS.usual), ME = list(WORDS.me), FILL = list(WORDS.fill), DID = list(WORDS.did), MEAL = Object.values(lists(WORDS.meal));
const ATE = list(WORDS.ate), AROUND = lists(WORDS.around);
const WHEN = [...Object.values(lists(WORDS.day)), ...Object.values(lists(WORDS.part))];
const NO = list(WORDS.no), NOT_OF_FOOD = list(WORDS.not_of_food), SHARED = list(WORDS.shared), AND = list(WORDS.and), THEN = list(WORDS.then);
const NOT_A_DISH = [...WHEN, list(WORDS.joins), ATE, AROUND.after, AROUND.before, list(WORDS.but), list(WORDS.only), list(WORDS.at), list(WORDS.asking), ABOUT.medicine, ABOUT.water, ABOUT.sugar, ABOUT.pressure, ABOUT.sleep, ABOUT.weight, ABOUT.pain, FILL, DID, USUAL, list(WORDS.not_food), list(WORDS.some), list(WORDS.people), ME, list(WORDS.no), list(WORDS.and), list(WORDS.small), ...MEAL, ...Object.values(CLOCK), ...Object.values(UNITS)];
/** Only one question is asked, so the one that matters most comes first. */
const FIRST: Ask["about"][] = ["medicine", "medicine_new", "sugar", "usual", "minutes", "sleep"];
const join = (a: Span, b: Span | null): Span => (b ? { from: Math.min(a.from, b.from), to: Math.max(a.to, b.to) } : a);
const apart = (a: Span, b: Span) => Math.max(0, a.from - b.to, b.from - a.to);
const meets = (a: Span, b: Span) => a.from < b.to && b.from < a.to;

/**
 * Turns what the model marked into log lines. The model is only believed about words that are in the sentence:
 * every number is read from them here, every dish comes from our table, and a "no", a plan or someone else's plate stops a line even when the model missed it.
 */
export function resolve(things: Thing[], a: Asked): Lines | { danger: "low_sugar" } {
  const { language, words } = a, o = { language }, t = tokens(words), whole: Span = { from: 0, to: t.length }, cut = parts(t, language);
  const clock: Clock = { now: a.now, zone: a.zone, meals: { ...USUAL_MEALS, ...a.meals } };
  const lines: Draft[] = [], asks: Ask[] = [], left: string[] = [], used: Span[] = [], numbers: Span[] = [];
  const before: Partial<Record<Logged, { said: Said; part: Part }>> = {};
  const speak = (key: keyof typeof WORDS.ask) => WORDS.ask[key][language];

  /** Where the copied words stand. When they stand there twice, the place that isn't taken yet, nearest to `by`. */
  const place = (piece: string, by?: Span | null, taken: Span[] = []): Span | null => {
    const p = places(piece, t).filter((s) => !taken.some((u) => meets(u, s)));
    return p.sort((x, y) => (by ? apart(x, by) - apart(y, by) : 0))[0] ?? null;
  };
  const spans = things.map((x) => { const what = place(x.what); return { x, what, amount: place(x.amount, what), time: place(x.time, what) }; });

  function add<K extends Logged>(kind: K, data: DataOf[K], w: When, sure: Draft["sure"], span: Span): boolean {
    const d = draft(kind, data, w, sure, span);
    // The model sometimes marks one thing twice. Food is told apart by where it stands.
    if (!d) left.push(said(words, t, span)); else if (kind === "meal" || !lines.some((l) => l.kind === kind && JSON.stringify(l.data) === JSON.stringify(d.data))) lines.push(d);
    return Boolean(d);
  }
  function draft<K extends Logged>(kind: K, data: DataOf[K], w: When, sure: Draft["sure"], span: Span): Draft | null {
    const ok = DATA[kind].safeParse(data);
    return ok.success ? ({ kind, data: ok.data, happened_at: w.at.toISOString(), time: w.how, sure, piece: said(words, t, span) } as Draft) : null;
  }
  /** What the marked time says, filled up from the same part of the sentence. Food takes over the time of the food before it. */
  function time(kind: Logged, span: Span, marked: Span | null, inherit = kind === "meal"): Said {
    const part = partOf(cut, span), here = timeIn(t, part, language), own = marked ? timeIn(t, marked, language) : {};
    let s: Said = here;
    if (saysWhen(own)) s = own.old || own.ago !== undefined ? own : { ...own, day: own.day ?? here.day, part: own.part ?? (own.meal ? undefined : here.part), meal: own.meal ?? (own.part || own.clock !== undefined ? undefined : here.meal), off: own.meal ? own.off : own.part || own.clock !== undefined ? undefined : here.off };
    if (inherit && !saysWhen(s)) s = shared(part) ?? s;
    before[kind] = { said: s, part };
    return s;
  }
  /** "2 rotis, dal and rice for lunch": one verb, so one time, wherever it was said. A part with a verb of its own keeps to itself, unless it only adds a drink to the meal: "and had a glass of buttermilk". */
  function shared(part: Part): Said | null {
    const verb = (p: Part) => has(DID, t, p, o), last = before.meal, adds = at(AND, t, part.from, o) > 0 && !has(THEN, t, part, o) && dishesIn(t, part, language).found.every((f) => /glass|cup/.test(f.dish.measure));
    const one = (p: Part) => !(verb(p) && verb(part)) || (adds && cut.indexOf(p) === cut.indexOf(part) - 1);
    if (last && saysWhen(last.said) && one(last.part)) return last.said;
    for (const p of cut.slice(cut.indexOf(part) + 1)) {
      if (!one(p) || p.no || p.will || p.other || !spans.some((s) => s.x.kind === "meal" && s.what && partOf(cut, s.what) === p)) return null;
      const s = timeIn(t, p, language); if (saysWhen(s)) return s;
    }
    return null;
  }
  /** Numbers that tell the time are never amounts. */
  const timed = [...clocks(t, whole, language).map((c) => c.span), ...lengths(t, whole, language)];
  const digits = numbersIn(t, whole, language).filter((n) => !timed.some((u) => meets(u, n)));
  /** "3 times", "50 rupees" and "5 of us" count something else. */
  const counts = (x: Span) => !at(NOT_OF_FOOD, t, x.to, o);
  /** Someone says here that they ate, or says "I". */
  const mine = (p: Part) => (p.me || has(ATE, t, p, o)) && !p.no && !p.will && !p.other;
  const free = (s: Span) => counts(s) && !numbers.some((u) => meets(u, s)) && !timed.some((u) => meets(u, s));
  const small = (s: Span) => { for (let i = s.from; i < s.to; i++) { const n = at(FILL, t, i, o, s.to) || at(DID, t, i, o, s.to); if (!n) return false; i += n - 1; } return true; };

  /** The sentence's own amounts. The mark only points at one of them. */
  const amounts = amountsIn(t, language), pointed = (marked: Span | null) => (marked ? amounts.filter((x) => meets(x, marked)) : []);
  /** "2 slices of brown bread": what comes next, past the small words, is a food. */
  const foodAfter = (x: Span) => { const { to } = partOf(cut, x); let k = x.to; for (let n = 1; n && k < to; k += n) n = at(FILL, t, k, o, to); return k < to && dishesIn(t, { from: k, to: Math.min(to, k + 4) }, language).found.some((f) => f.span.from === k); };

  /** How much of `what` was said: the amount the model marked, if it stands next to it, or else a number that does. */
  function amount(what: Span, marked: Span | null): Amount | null {
    const home = partOf(cut, what);
    const near = (x: Amount): boolean => {
      if (!free(x) || meets(x, what)) return false;
      const there = partOf(cut, x);
      // "My son ate four, I only had one." The number is in the part that is about me, and isn't of another food.
      if (there !== home) return pointed(marked).includes(x) && mine(there) && !foodAfter(x);
      if (there.will || there.other || has(SHARED, t, there, o)) return false;
      if (x.to <= what.from) return small({ from: x.to, to: what.from });
      // "idli 3 khayi", but not "an apple and 5 almonds": that number belongs to what follows it.
      return small({ from: what.to, to: x.from }) && !foodAfter(x) && (x.unit !== null || x.to >= home.to || at(DID, t, x.to, o, home.to) > 0);
    };
    return pointed(marked).find(near) ?? amounts.filter((x) => x.to <= what.from).reverse().find(near) ?? amounts.find((x) => x.from >= what.to && near(x)) ?? null;
  }

  // "Same as usual" is a fixed phrase with a fixed answer, so nobody has to mark it.
  const usuals = all(USUAL, t, whole, o).filter((u) => { const p = partOf(cut, u); return !(p.no || p.will || p.other || p.asks); });
  for (const u of usuals) usual(u);
  for (const { x, ...s } of spans) {
    const span = s.what ?? s.amount ?? s.time;
    // Words that aren't in the sentence were made up.
    if (!span || x.kind === "usual" || usuals.some((u) => meets(u, span) || (x.kind === "meal" && partOf(cut, u) === partOf(cut, span) && !dishesIn(t, span, language).found.length))) continue;
    const kind = x.kind === "meal" && drinksWater(span) ? "water" : x.kind;
    let part = partOf(cut, span);
    const other = s.amount && partOf(cut, s.amount);
    if (other && other !== part && (["weight", "pressure", "sugar"].includes(kind) || (mine(other) && (part.other || part.will || part.no) && pointed(s.amount).some((x) => !foodAfter(x))))) part = other;
    // "Forgot to take it" is a no, even when the model calls it a plan.
    const how = x.how === "plan" && part.no ? "not_done" : x.how;
    if (part.asks || part.will || part.other || how === "plan" || how === "someone_else") continue;
    // "Mummy ka BP 150 by 90" is her pressure. We say that we left it, and don't file it as yours.
    if (part.theirs && !["meal", "water", "workout"].includes(kind)) {
      if (kind === "sugar" && tooLow(s.amount, part)) return { danger: "low_sugar" };
      left.push(said(words, t, span)); continue;
    }
    const off = part.no || how === "not_done";
    if (off && !["medicine", "mood", "weight", "pressure", "sugar", "sleep"].includes(kind)) continue;
    if (kind === "meal") meal(s.what, s.amount, s.time);
    else if (kind === "water") water(span, s.amount, s.time, part);
    else if (kind === "sleep") sleep(span, s.amount, s.time);
    else if (kind === "mood") mood(span, s.time, part);
    else if (kind === "weight") weight(span, s.amount, s.time, part);
    else if (kind === "pressure") pressure(span, s.amount, s.time, part);
    else if (kind === "sugar") { if (sugar(span, s.amount, s.time, part)) return { danger: "low_sugar" }; }
    else if (kind === "medicine") medicine(span, s.time, part, how === "not_done");
    else if (kind === "pain") pain(span, s.time, part);
    else workout(span, s.amount, s.time, part);
  }
  asks.sort((p, q) => FIRST.indexOf(p.about) - FIRST.indexOf(q.about));
  const [ask, ...later] = asks;
  for (const l of later) left.push(l.piece);
  return { lines, ...(ask && { ask }), ...(left.length && { left: [...new Set(left)] }) };

  function drinksWater(s: Span) { return has(ABOUT.water, t, s, o) && !dishesIn(t, s, language).found.length; }

  function meal(what: Span | null, marked: Span | null, time_: Span | null) {
    if (!what) return;
    // The model may leave the number inside the name: "2 rotis".
    const first = amountAt(t, what.from, language, what.to); let name = first && first.to < what.to && free(first) ? { from: first.to, to: what.to } : what;
    while (name.to > name.from && at(DID, t, name.to - 1, o)) name = { from: name.from, to: name.to - 1 };
    // "Banana bread" is one dish we don't know, even when only one of the two words was marked.
    while (name.to > name.from && timeAt(name.from)) name = { from: name.from + timeAt(name.from), to: name.to };
    // Marked too much: "table 4, two dosas and one coffee". Only the dishes we know are kept, each with the number beside it.
    const many = amounts.filter((x) => inside(x, name)).length > 0 || t.slice(name.from + 1, name.to).some((x) => x.gap), around = many ? null : beside(name); if (around) name = around;
    const { found, left: rest } = dishesIn(t, name, language), known = !around && found.length > 0 && !rest.length && together(found);
    const say = time("meal", what, time_), w = when(say, clock); if (!w) { left.push(said(words, t, what)); return; }
    const slot = slotOf(say, w.at, a.zone);
    if (many) { const all_ = dishesIn(t, name, language).found; if (!all_.length) left.push(said(words, t, what)); for (const f of all_) one(f, amount(f.span, null)); return; }
    const inName = name !== what ? first : null;
    if (!known) {
      const s = trimmed(t, name, language);
      if (!s || used.some((u) => meets(u, s)) || !isName(s)) return;
      // "Milk with no sugar in it" is something said about a dish, not the name of one.
      if (has(NO, t, s, o)) { left.push(said(words, t, what)); return; }
      used.push(s); const m = inName ?? amount(s, marked), i = unknown(said(words, t, s), m); if (m) numbers.push(m);
      add("meal", { slot, items: [i.item] }, w, i.sure, join(s, m)); return;
    }
    // "One plate rajma chawal": the plate is of rice. "2 idli sambar": the number is of what follows it.
    const m = inName ?? amount(name, marked), of = m && m.unit === "plate" ? found.find((f) => WORDS.together.staples.includes(f.dish.id)) ?? found[0] : found[0];
    if (m) numbers.push(m);
    for (const f of found) one(f, f === of ? m : null);
    function one(f: Found, m: Amount | null) {
      if (used.some((u) => meets(u, f.span))) return;
      used.push(f.span); const i = item(f.dish, m, f.loose || strange(f.span)); add("meal", { slot, items: [i.item] }, w!, i.sure, join(f.span, m));
    }
  }
  /** Dishes that touch this one, when they aren't things people eat together. */
  function beside(s: Span): Span | null {
    const part = dishesIn(t, partOf(cut, s), language).found, run = { ...s };
    for (let grew = true; grew;) { grew = false; for (const f of part) { if (f.span.to === run.from && !t[run.from].gap) { run.from = f.span.from; grew = true; } if (f.span.from === run.to && !t[run.to]?.gap) { run.to = f.span.to; grew = true; } } }
    return (run.from < s.from || run.to > s.to) && !together(part.filter((f) => inside(f.span, run))) ? run : null;
  }
  /** "Avocado toast" and "gatte ki sabzi" are more than the dish we know, in case only the last word was marked. */
  function strange(s: Span): boolean {
    const { from } = partOf(cut, s); let k = s.from; if (k <= from || t[k].gap) return false;
    while (k - 1 > from && at(OF, t, k - 1, o)) k--;
    const word = { from: k - 1, to: k };
    return t[k - 1].n === undefined && dishesIn(t, word, language).left.length > 0 && isName(word) && !amounts.some((x) => meets(x, word));
  }
  /** The model sometimes copies the time along with the name: "last night biryani". */
  function timeAt(i: number) { return Math.max(...WHEN.map((l) => at(l, t, i, o))); }
  /** Something must be left once the words for times, meals, medicines and readings are gone. "For lunch" names no dish. */
  function isName(s: Span) {
    for (let i = s.from; i < s.to; i++) { const n = Math.max(...NOT_A_DISH.map((l) => at(l, t, i, o, s.to))); if (n) i += n - 1; else if (t[i].n === undefined && /\p{L}[\p{L}\p{M}]/u.test(t[i].raw)) return true; }
    return false;
  }
  function usual(span: Span) {
    const say = time("meal", span, null, false), w = when(say, clock); if (!w || asks.some((q) => q.about === "usual")) return;
    const slot = slotOf(say, w.at, a.zone), mine = a.usual?.[slot];
    if (!mine?.length) { asks.push({ about: "usual", words: speak("usual"), piece: said(words, t, span), rest: { kind: "meal", slot, happened_at: w.at.toISOString() } }); return; }
    for (const u of mine) {
      const n = tokens(u.dish), f = DISH.get(u.dish) ?? dishesIn(n, { from: 0, to: n.length }, language).found[0]?.dish, h = tokens(u.how_much ?? ""), m = h.length ? amountAt(h, 0, "en") : null;
      const i = f ? item(f, m, false) : unknown(u.dish, m); add("meal", { slot, items: [i.item] }, w, i.sure, span);
    }
  }
  function water(span: Span, marked: Span | null, time_: Span | null, part: Part) {
    // The same words, marked twice, are one drink.
    const name = all(ABOUT.water, t, part, o)[0] ?? all(ABOUT.water, t, whole, o)[0]; if (!name || (marked && numbers.some((u) => meets(u, marked)))) return;
    const fits = (x: Amount) => free(x) && (x.unit === null || x.unit in WORDS.ml_in) && !foodAfter(x), m = pointed(marked).find(fits) ?? amounts.find((x) => partOf(cut, x) === partOf(cut, name) && fits(x)) ?? null;
    const w = when(time("water", span, time_), clock); if (!w || (!m && lines.some((l) => l.kind === "water"))) return;
    // "Drank water 3 times" doesn't say how much, and one glass would be wrong.
    if (!m && amounts.some((x) => partOf(cut, x) === part && !counts(x))) { left.push(said(words, t, span)); return; }
    if (m) numbers.push(m);
    const unit = (m?.unit ?? "glass") as keyof typeof WORDS.ml_in;
    add("water", { ml: Math.round((m?.n ?? 1) * WORDS.ml_in[unit]) }, w, m?.unit && !m.two && !WORDS.ml_unsure.includes(unit) ? "said" : "guess", join(span, m));
  }
  function sleep(span: Span, marked: Span | null, time_: Span | null) {
    if (!has(ABOUT.sleep, t, whole, o) || lines.some((l) => l.kind === "sleep")) return;
    const mine = cut.filter((p) => has(ABOUT.sleep, t, p, o) || has(ABOUT.woke, t, p, o) || [span, marked, time_].some((s) => s && partOf(cut, s) === p)), near = { from: mine[0].from, to: mine.at(-1)!.to };
    const ago = (l: Span) => has(CLOCK.ago, t, { from: l.to, to: Math.min(t.length, l.to + 2) }, o), long = [...(marked ? lengths(t, marked, language) : []), ...mine.flatMap((p) => lengths(t, p, language))].filter((l) => !ago(l) && l.n <= 1440)[0];
    const say = time("sleep", span, time_), nap = ["noon", "afternoon", "evening"].includes(say.part ?? "") , two = long ? [] : clocks(t, near, language, true);
    const wokeFirst = two.length === 2 && has(ABOUT.woke, t, partOf(cut, two[0].span), o) && !has(ABOUT.sleep, t, partOf(cut, two[0].span), o), night = two.length === 2 ? nightOf(two[wokeFirst ? 1 : 0], two[wokeFirst ? 0 : 1], nap) : null;
    // A night belongs to the morning you woke up. "Last night" and "yesterday" both end today.
    const day = addDays(dayOf(a.now, a.zone), (say.day ?? 0) <= -2 ? say.day! + 1 : 0), up = moment(day, night ? minutes(night.to) : 420, a.zone);
    const w: When | null = say.old ? null : nap ? when(say, clock) : { at: up > a.now ? a.now : up, how: night ? "said" : "part" };
    if (!w) return;
    const felt = which(SLEPT, t, near, o)?.key, all_ = long ? join(span, long) : night ? join(join(span, two[0].span), two[1].span) : span;
    if (long) add("sleep", { hours: Math.round((long.n / 60) * 100) / 100, ...(felt && { felt }) }, w, "said", partOf(cut, long) === partOf(cut, span) ? all_ : long);
    else if (night) add("sleep", { ...night, ...(felt && { felt }) }, w, "said", all_);
    else asks.push({ about: "sleep", words: speak("sleep"), piece: said(words, t, span), rest: { kind: "sleep", happened_at: w.at.toISOString() } });
  }
  function minutes(c: string) { return Number(c.slice(0, 2)) * 60 + Number(c.slice(3)); }
  function mood(span: Span, time_: Span | null, part: Part) {
    if (lines.some((l) => l.kind === "mood")) return;
    const m = which(MOOD, t, span, o) ?? which(MOOD, t, part, o), w = when(time("mood", span, time_), clock);
    if (m && w) add("mood", { is: m.key }, w, "said", join(span, m.span)); else left.push(said(words, t, span));
  }
  function readings(marked: Span | null, part: Part) { const n = digits.filter((n) => partOf(cut, n) === part); return [...n.filter((n) => marked && meets(n, marked)), ...n]; }
  function weight(span: Span, marked: Span | null, time_: Span | null, part: Part) {
    const n = has(ABOUT.weight, t, whole, o) ? readings(marked, part).find((n) => n.n >= 20 && n.n <= 900) : undefined, w = when(time("weight", n ?? span, time_), clock);
    if (!w) return;
    // "Lost 22 kilos" is not what someone weighs.
    if (!n || has(ABOUT.weight_changed, t, part, o)) { left.push(said(words, t, span)); return; }
    const pounds = has(UNITS.lb, t, { from: n.to, to: Math.min(t.length, n.to + 1) }, o);
    add("weight", { kg: Math.round((pounds ? n.n / 2.20462 : n.n) * 10) / 10 }, w, "said", join(span, n));
  }
  function pressure(span: Span, marked: Span | null, time_: Span | null, part: Part) {
    if (!has(ABOUT.pressure, t, whole, o) && !t.some((x) => x.slash)) return;
    const beat = all(ABOUT.pulse, t, whole, o)[0], pulse = beat && numbersIn(t, { from: beat.to, to: Math.min(t.length, beat.to + 5) }, language)[0];
    const pair = (all_: Num[]) => { const n = all_.filter((n) => !(pulse && meets(pulse, n))); return n.length > 2 && n[0].n === 1 && n[1].n >= 10 && n[1].n < 100 ? [{ ...n[1], n: 100 + n[1].n, from: n[0].from }, ...n.slice(2)] : n; };
    const n = [digits.filter((x) => marked && meets(x, marked)), digits.filter((x) => partOf(cut, x) === part), digits].map(pair).find((n) => n.length >= 2 && n[0].n > n[1].n && n[0].n >= 60);
    const w = when(time("pressure", n?.[0] ?? span, time_), clock); if (!w) return;
    if (!n) { left.push(said(words, t, span)); return; }
    add("pressure", { high: n[0].n, low: n[1].n, ...(pulse && { pulse: pulse.n }) }, w, "said", join(join(span, n[0]), pulse && partOf(cut, pulse) === part ? pulse : n[1]));
  }
  /** A meter under 70 is a sign of danger, whoever it is about. */
  function tooLow(marked: Span | null, part: Part) { const n = has(ABOUT.sugar, t, whole, o) && readings(marked, part).find((n) => n.n >= 20 && n.n <= 700); return Boolean(n && n.n < 70); }
  /** True when the number itself is a sign of danger, whatever the danger check said. */
  function sugar(span: Span, marked: Span | null, time_: Span | null, part: Part): boolean {
    if (!has(ABOUT.sugar, t, whole, o)) return false;
    const n = [...readings(marked, part), ...cut.flatMap((p) => (p.will || p.other ? [] : readings(null, p)))].find((n) => n.n >= 20 && n.n <= 700 && !numbers.some((u) => meets(u, n))), w = when(time("sugar", n ?? span, time_, false), clock);
    if (!w) return false;
    if (!n) { left.push(said(words, t, span)); return false; }
    if (n.n < 70) return true;
    numbers.push(n);
    const all_ = join(span, partOf(cut, n) === part ? n : null), line = (at_: DataOf["sugar"]["when"], sure: Draft["sure"]) => draft("sugar", { mg_dl: n.n, when: at_ }, w, sure, all_);
    const about = which(SUGAR, t, part, o) ?? which(SUGAR, t, whole, o), meal = timeIn(t, part, language), at_ = about?.key ?? (meal.off ? (meal.off > 0 ? "after_food" : "before_food") : null);
    if (at_) { add("sugar", { mg_dl: n.n, when: at_ }, w, "said", all_); return false; }
    asks.push({ about: "sugar", words: speak("sugar"), piece: said(words, t, all_), choices: (["fasting", "before_food", "after_food"] as const).map((k) => ({ words: speak(k), lines: [line(k, "said")!].filter(Boolean) })) });
    return false;
  }
  function medicine(span: Span, time_: Span | null, part: Part, marked_no: boolean) {
    const w = when(time("dose", span, time_), clock), piece = said(words, t, span); if (!w) return;
    let m = whichMedicine(t, span, a.medicines, language, part); if (m.is === "none") return;
    if (m.is === "several") { const named = whichMedicine(t, part, a.medicines, language); if (named.is === "one" && named.sure === "said") m = named; }
    // Taken or not is the one thing that must be right. When the words and the model disagree, nobody writes it down.
    if (part.no !== marked_no) { left.push(piece); return; }
    const dose = (name: string, sure: Draft["sure"]) => draft("dose", { medicine: name, taken: !part.no }, w, sure, span)!;
    if (m.is === "one") { const { name } = m.medicine; if (!lines.some((l) => l.kind === "dose" && l.data.medicine === name)) lines.push(dose(name, m.sure)); return; }
    if (asks.some((q) => q.about.startsWith("medicine"))) { left.push(piece); return; }
    if (m.is === "new") { asks.push({ about: "medicine_new", words: speak("medicine_new"), piece }); return; }
    const each = m.medicines.map((x) => ({ words: x.name, lines: [dose(x.name, "said")] }));
    asks.push({ about: "medicine", words: speak("medicine"), piece, choices: [...each, { words: speak("all"), lines: each.flatMap((c) => c.lines) }] });
  }
  function pain(span: Span, time_: Span | null, part: Part) {
    if (!has(ABOUT.pain, t, whole, o)) return;
    const b = which(BODY, t, span, o) ?? which(BODY, t, part, o), side = which(SIDE, t, part, o)?.key, w = when({ ...time("pain", span, time_), old: false }, clock);
    const name = b?.key ?? (() => { const s = trimmed(t, span, language); return s ? said(words, t, s) : null; })(); if (!w || !name) return;
    add("pain", { part: name, ...(side && { side }), ...outOfTen(part) }, w, "said", join(span, b?.span ?? null));
  }
  /** Only "4 out of 10" is a number for pain. "3 days" isn't. */
  function outOfTen(part: Part): { how_bad?: number } {
    const n = [part, cut[cut.indexOf(part) + 1]].filter(Boolean).flatMap((p) => numbersIn(t, p, language)).filter((n) => !timed.some((u) => meets(u, n)));
    for (let i = 0; i + 1 < n.length; i++) {
      const [p, q] = [n[i], n[i + 1]]; if (q.from - p.to > 3 || !(t[q.from].slash || has(ABOUT.out_of, t, { from: p.to, to: q.from }, o))) continue;
      const bad = q.n === 10 ? p.n : p.n === 10 ? q.n : NaN; if (bad >= 0 && bad <= 10) return { how_bad: bad };
    }
    return {};
  }
  function workout(span: Span, marked: Span | null, time_: Span | null, part: Part) {
    const act = which(WORKOUT, t, span, o) ?? which(WORKOUT, t, part, o), s = act ? null : trimmed(t, span, language), name = act && act.key !== "sport" ? act.key : said(words, t, act?.span ?? s ?? { from: 0, to: 0 });
    // Hours of sleep are no exercise, and neither is "about".
    if (!name || (!act && (!isName(s!) || has(ABOUT.sleep, t, whole, o)))) return;
    const say = time("workout", span, time_), w = when(say, clock); if (!w || lines.some((l) => l.kind === "workout" && l.data.name === name)) return;
    // "Lunch ke do ghante baad" says when. So does "two hours after lunch", unless we know the exercise: "walked 40 minutes after dinner".
    const since = (l: Span) => { const next = { from: l.to, to: Math.min(t.length, l.to + 1) }; return has(CLOCK.ago, t, next, o) || ((has(AROUND.after, t, next, o) || has(AROUND.before, t, next, o)) && !(act && /^(after|before)$/i.test(t[l.to].raw))); };
    const long = [...(marked ? lengths(t, marked, language) : []), ...lengths(t, part, language)].filter((l) => l.n <= 600 && !since(l))[0] ?? bare(marked, part);
    if (long) add("workout", { name, minutes: long.n, sets: 0 }, w, "said", partOf(cut, long) === partOf(cut, span) ? join(span, long) : long);
    else asks.push({ about: "minutes", words: speak("minutes"), piece: said(words, t, span), rest: { kind: "workout", name, happened_at: w.at.toISOString() } });
  }
  /** "Planning 30 minutes tomorrow, today I did 20": the unit was said once. */
  function bare(marked: Span | null, part: Part) {
    if (!marked || partOf(cut, marked) !== part || !part.me) return undefined;
    const n = numbersIn(t, marked, language), minutes = has(CLOCK.minute, t, { from: 0, to: part.from }, o);
    return minutes && n.length === 1 && n[0].to >= part.to && n[0].n >= 1 ? n[0] : undefined;
  }
}
