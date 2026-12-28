// The person's own day, put together from what this device holds: logs, plan, medicines and meals. No model has a part in it.
import { minutesOf, placeMeals, USUAL_MEALS, type Slot } from "@taal/rules";
import { addDays, dayOf, type Entry as Log, type PlanItem } from "@taal/store";
import { cycleStart, personOf, planToday, underAge, type Held } from "@/device/person";
import { SWITCHES } from "@/switches";
import type { Beat, Beats } from "../parts";
import type { Say, WordKey } from "../shell/words";
import { there, cardName, dayMinutes, reasons, wordsOf, type SmallWords } from "../week/words";
import type { Day, Entry, RealmId, Tab } from "./day";

export interface Own { held: Held; plan: readonly PlanItem[]; waiting?: ReadonlySet<string>; small?: SmallWords; dish?: (id: string) => string; signal?: boolean; /** Said to someone who is back after some days: three easy minutes come first, and the plan is still in the list. */ welcome?: string; /** Said when all is done and tomorrow has no workout. */ rest?: string }
const SLOTS: readonly Slot[] = ["breakfast", "lunch", "dinner"];

/** 18:05 as 6:05, the way it is said at home. */
export const homeClock = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")}`; };
export const clockIn = (at: string | Date, zone: string) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: zone }).format(new Date(at));
export const hours = (h: number, say: Say) => { const all = Math.round(h * 60), m = all % 60; return m ? say("day.hours", { h: Math.floor(all / 60), m: String(m).padStart(2, "0") }) : say("day.hours.whole", { h: all / 60 }); };
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** One log in plain words, and the realm it belongs to. */
const HALVES: Record<string, string> = { "0.25": "¼", "0.5": "½", "0.75": "¾" };
/** "2 piece" is 2, "0.5 katori" is ½ katori, "1 plate, 6 pieces" is 1 plate. A dish that is its own measure is only counted: "2 roti" is 2. */
export function amount(how: string | undefined, say: Say): string {
  const m = /^(\d+(?:\.\d+)?)(?: ([a-z]+?)s?(?:[ ,].*)?)?$/.exec(how ?? ""); if (!m) return how ?? "";
  const whole = Math.trunc(+m[1]), part = HALVES[String(+(+m[1] - whole).toFixed(2))], n = part ? `${whole || ""}${part}` : m[1];
  const unit = `unit.${m[2]}`;
  return !m[2] || m[2] === "piece" || !there(unit) ? n : `${n} ${say(unit)}`;
}
export function logLine(e: Log, o: Pick<Own, "held" | "dish">, say: Say): { what: string; realm: RealmId } {
  const d = e.data as never as Record<string, never>, name = (id: string) => { const c = o.held.cards.find((x) => x.id === id); return c ? cardName(c) : id.replaceAll("_", " "); };
  switch (e.kind) {
    case "meal": return { what: upper(e.data.items.map((i) => [amount(i.how_much, say), o.dish?.(i.dish) ?? i.dish.replaceAll("_", " ")].filter(Boolean).join(" ")).join(", ")), realm: "food" };
    case "water": return { what: say("day.log.water", { n: e.data.ml }), realm: "food" };
    case "set": return { what: say("day.log.set", { name: name(e.data.move) }), realm: "move" };
    case "workout": return { what: say("day.log.workout", { name: upper(name(e.data.name)), n: e.data.minutes }), realm: "move" };
    case "breath": return { what: say("day.log.breath", { name: name(e.data.which), n: Math.max(1, Math.round(e.data.minutes)) }), realm: "mind" };
    case "sleep": return { what: say("day.log.slept", { time: hours(e.data.hours, say) }), realm: "health" };
    case "mood": return { what: say(`day.log.mood.${e.data.is}`), realm: "mind" };
    case "weight": return { what: say("day.log.weight", { n: e.data.kg }), realm: "health" };
    case "pressure": return { what: say("day.log.pressure", { high: e.data.high, low: e.data.low }), realm: "health" };
    case "sugar": return { what: say("day.log.sugar", { n: e.data.mg_dl }), realm: "health" };
    case "dose": return { what: say(e.data.taken ? "day.log.taken" : "day.log.skipped", { name: e.data.medicine }), realm: "health" };
    case "pain": { const key = `body.${e.data.part}`; let part = e.data.part.replaceAll("_", " "); try { part = say(key as WordKey) || part; } catch { /* the person's own word for it */ } return { what: upper(say("day.log.pain", { part })), realm: "health" }; }
    default: return { what: String(d.words ?? ""), realm: "health" };
  }
}

/** The seven beats of the cycle we are in. It began on the day setup was finished, and begins again every seven days. */
export function beatsOf(o: Own): Beats {
  const { entries, now, zone } = o.held, today = dayOf(now, zone);
  const start = cycleStart(o.held), done = new Set(entries.filter((e) => !e.gone && e.kind !== "unread").map((e) => e.day));
  return Array.from({ length: 7 }, (_, n): Beat => {
    const day = addDays(start, n), plan = o.plan.filter((i) => i.day === day);
    if (done.has(day)) return "done";
    // Rest is a beat of its own, on the day it was planned for.
    return day <= today && plan.length > 0 && !plan.some((i) => i.kind === "move") ? "rest" : "open";
  }) as unknown as Beats;
}

/** Today's doses, each with whether it has been taken. The first tablet logged ticks off the first time of day. */
export function dosesToday(o: Own): { name: string; at: string; done: Log | null }[] {
  const today = dayOf(o.held.now, o.held.zone), logs = o.held.entries.filter((e): e is Log<"dose"> => e.kind === "dose" && !e.gone && e.sure !== "guess" && e.day === today);
  return o.held.profile.medicines.filter((m) => m.active).flatMap((m) => {
    const mine = logs.filter((l) => l.data.medicine.toLowerCase() === m.name.toLowerCase());
    return m.times.map((at, n) => ({ name: m.name, at, done: (mine[n] as Log | undefined) ?? null }));
  }).sort((a, b) => a.at.localeCompare(b.at));
}

export function realDay(o: Own, say: Say): Day {
  const { held } = o, { profile, now, zone, cards } = held, who = personOf(held), today = dayOf(now, zone), clock = clockIn(now, zone), late = clock < "04:00" ? 1440 : 0, minute = minutesOf(clock) + late;
  const { items, why } = planToday(held, o.plan), logs = held.entries.filter((e) => !e.gone && e.day === today), kind = <K extends Log["kind"]>(k: K) => logs.filter((e) => e.kind === k) as unknown as Log<K>[];
  const usual = profile.setup.meal_times ?? USUAL_MEALS, placed = placeMeals(profile.medicines, usual), eaten = new Set(kind("meal").map((m) => m.data.slot));
  const moves = items.filter((i) => i.kind === "move"), open = moves.filter((i) => i.state === "to_do"), gate = who.facts.gate, over = who.facts.marks.includes("today_over");

  // ---- Move
  const names = (all: readonly PlanItem[]) => { const n = all.slice(0, 3).map((i) => wordsOf(i, cards, say).name); return all.length > 3 ? `${n.join(", ")} ${say("plan.more", { n: all.length - 3 })}` : n.join(", "); };
  const walk = items.find((i) => i.kind === "walk" && i.state === "to_do"), yoga = cards.find((c) => c.id === "surya_namaskar") ?? cards.find((c) => c.group === "yoga"), gym: Tab = gate === "doctor"
    ? { id: "gym", place: "gym", next: say(underAge(profile, now) ? "setup.about.adult" : "day.move.doctor"), why: [], go: "begin", href: "/move/now?do=belly_breath", shows: ["belly_breath", "easy_seat"] }
    : open.length && !over ? { id: "gym", place: "gym", next: say("day.move", { names: names(open), n: dayMinutes(open, cards) }), why: reasons([...open.flatMap((i) => i.why), ...why], say).slice(0, 4), go: "start", href: SWITCHES.flows ? "/move/now?begin" : "/move/now", shows: [...open.map((i) => i.what.split(" ")[0]), "squat"] }
    : { id: "gym", place: "gym", next: over ? say("why.today_over") : moves.length ? (o.rest && !o.plan.some((i) => i.kind === "move" && i.day === addDays(today, 1)) ? o.rest : say("day.move.done")) : say("day.move.rest"), why: over ? [] : reasons(moves.length ? why : [...items.filter((i) => i.kind !== "breath").flatMap((i) => i.why), ...why], say), go: "all", href: "/move", shows: ["cat_cow", "easy_seat"] };
  const back: Tab | null = o.welcome && gate !== "doctor" && !over ? { id: "gym", place: "gym", next: o.welcome, why: [], go: "start", href: SWITCHES.flows ? "/move/now?easy&begin" : "/move/now?easy", shows: ["sit_to_stand", "cat_cow", "easy_seat"] } : null;
  const yogaTab: Tab[] = yoga && gate === "go" && !over ? [{ id: "yoga", place: "temple", next: say("day.yoga", { name: cardName(yoga) }), why: [], go: "begin", href: `/move/now?do=${yoga.id}`, shows: [yoga.id] }] : [];

  // ---- Food
  const due = SLOTS.filter((s) => !eaten.has(s) && minutesOf(placed.meals[s]) <= minute), coming = SLOTS.find((s) => !eaten.has(s) && minutesOf(placed.meals[s]) > minute), ask = due.at(-1) ?? null, p = who.facts.protein_g, noNumbers = who.facts.marks.includes("no_weight_goals");
  const small = o.plan.find((i) => i.kind === "meal" && i.day >= addDays(today, -6)), smallWords = small && o.small?.[small.what];
  const food: Tab[] = [
    { id: "today", place: "thali", next: ask ? say(`day.food.${ask}`) : coming ? say("day.food.next", { meal: say(`day.meal.${coming}`), time: homeClock(placed.meals[coming]) }) : say("day.food.all"), why: [...(p && !noNumbers ? [say("day.food.protein", { low: Math.round(p[0]), high: Math.round(p[1]) })] : []), ...(placed.why.some((w) => w.slot === (ask ?? coming)) ? [say("day.food.why.medicine")] : [])], go: "tell" },
    { id: "week", place: "thali", next: smallWords ? say("day.food.small", { what: smallWords }) : say("day.food.none"), why: smallWords ? reasons(small!.why, say) : [], go: "week", href: "/meals" },
  ];

  // ---- Mind and health
  const slept = kind("sleep").at(-1), doses = dosesToday(o), next = doses.find((d) => !d.done), lateDose = next && minutesOf(next.at) + 15 < minute;
  const health: Tab[] = [
    { id: "sleep", place: "reeds", next: slept ? say("day.sleep.had", { time: hours(slept.data.hours, say) }) : say("day.sleep.ask"), why: slept ? reasons(why.filter((w) => w.startsWith("sleep")), say) : [], go: slept ? "sleep" : "tell", ...(slept && { href: "/progress" }), shows: ["shavasana", "easy_seat"] },
    { id: "medicines", place: "reeds", next: !doses.length ? say("day.medicine.none") : next ? say(lateDose ? "day.medicine.late" : "day.medicine.next", { name: next.name, time: homeClock(next.at) }) : say("day.medicine.all"), why: [], go: doses.length ? "all" : "add", href: "/you#medicines", shows: ["mountain", "easy_seat"] },
    { id: "body", place: "reeds", next: say("day.body"), why: [], go: "point", href: "/pain", shows: ["mountain", "easy_seat"] },
  ];
  const mind: Tab[] = [
    { id: "talk", place: "bank", next: say("sample.mind.talk"), why: [], go: "talk", shows: ["easy_seat"] },
    { id: "breathe", place: "bank", next: say("sample.mind.breathe"), why: [], go: "begin", href: "/move/now?do=belly_breath", shows: ["belly_breath", "easy_seat"] },
    { id: "calm", place: "bank", next: say("day.calm"), why: [], go: "begin", href: "/calm", shows: ["shavasana", "easy_seat"] },
  ];

  // ---- the list: what happened, then what is to come
  const rows: (Entry & { sort: number })[] = [], when = (at: string) => { const m = minutesOf(at); return m < 240 ? m + 1440 : m; };
  const sets = new Map<string, Log<"set">[]>();
  for (const e of logs) {
    if (e.kind === "set") { sets.set(e.data.move, [...(sets.get(e.data.move) ?? []), e]); continue; }
    const at = clockIn(e.happened_at, zone), { what, realm } = logLine(e, o, say);
    rows.push({ id: e.id, time: homeClock(at), what, realm, done: true, sort: when(at), logs: [e.id], ...(e.kind === "unread" ? { unsent: true } : e.sure === "guess" ? { guess: true } : o.waiting?.has(e.id) && o.signal === false ? { unsent: true } : {}) });
  }
  for (const [, all] of sets) {
    const at = clockIn(all[0].happened_at, zone), one = logLine(all[0], o, say), name = cards.find((c) => c.id === all[0].data.move);
    rows.push({ id: all[0].id, time: homeClock(at), what: all.length > 1 ? say("day.log.sets", { name: name ? cardName(name) : all[0].data.move, n: all.length }) : one.what, realm: "move", done: true, sort: when(at), logs: all.map((e) => e.id) });
  }
  const later = (id: string, at: string, what: string, realm: RealmId, more: Partial<Entry>) => rows.push({ id, time: homeClock(at), what, realm, done: false, sort: when(at), ...more });
  for (const d of doses) if (!d.done) later(`dose ${d.name} ${d.at}`, d.at, d.name, "health", { go: "take", tick: { dose: d.name } });
  for (const s of SLOTS) if (!eaten.has(s)) later(`meal ${s}`, placed.meals[s], upper(say(`day.meal.${s}`)), "food", { go: SWITCHES.flows ? "tell" : "say" });
  if (open.length && !over) later("workout", open[0].slot, names(open), "move", /* the big button above begins it already, unless that one is the easy minutes */ SWITCHES.flows && !back ? {} : { go: "start", href: "/move/now" });
  if (walk && !over) later(walk.id, walk.slot, wordsOf(walk, cards, say).name, "move", { go: "done", tick: { plan: walk.id } });
  for (const b of items.filter((i) => i.kind === "breath" && i.state === "to_do")) later(b.id, b.slot, wordsOf(b, cards, say).name, "mind", { go: "begin", href: `/move/now?do=${b.what.split(" ")[0]}` });
  rows.sort((a, b) => Number(b.done || b.sort <= minute) - Number(a.done || a.sort <= minute) || a.sort - b.sort);

  const because = [...reasons(why, say), ...(placed.why.length ? [say("day.why.meals")] : []), ...(placed.ask.length ? [say("medicine.clash")] : [])];
  return {
    sample: false, gentle: gate !== "go", beats: beatsOf(o), realms: { move: [back ?? gym, ...yogaTab], food, mind, health }, now: homeClock(clock),
    today: rows.map(({ sort, ...e }) => (!e.done && sort <= minute ? { ...e, past: true } : e)), why: because.join(" ") || null,
  };
}
