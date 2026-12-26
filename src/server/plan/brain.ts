import "server-only";
import { rowOf } from "@taal/rules";
import type { Shaped } from "@taal/sarvam-router";
import type { PlanAsk, PlanIdea, Reason, Who } from "@/plan-turn.ts";
import table from "../../../content/food/small.json" with { type: "json" };
import { safeWords, said } from "../home/brain.ts";

const EVERYONE = `You are one of four specialists behind Taal, a health coach for people in India. Fixed rules have already made a safe plan for this person. You may suggest one small change to it, or nothing. The rules check your idea after you, and have the last word.

Suggest something only when a fact below gives a real reason for it. If the plan already does what this person needs, "do" is nothing. Never make up an idea just to have one.`;

const EACH: Record<Who, string> = {
  move: `YOU ARE MOVE, the movement coach. You look after what they train.
- swap: "what" goes out, "to" comes in. Both train the same part of the body. Only when a part has no day at all may "to" be for that part, in place of one whose part has two days or more.
- add: one more movement, on a day with time left, and only for a part that has no day at all. "to" is the new one, "what" is none.
- lighten: one set less of "what".
- Someone new to it gets level 1 or 2. Level 3 is for someone used to it.
- If no part is missing and nothing says to do less, do nothing.
- When the same muscles worked hard, or something hurts nearby, less or easier is the only good idea.`,
  food: `YOU ARE FOOD, a dietitian who knows Indian home food. There is one small food change for the whole week, and you may choose it.
- "to" is the one you choose from the list. The one that is there now doesn't give what the goal needs, so take one that is easy to do every day in an ordinary Indian kitchen. none only when nothing on the list is practical.
- Everything on the list adds something to a meal. You never suggest eating less, skipping or fasting.`,
  mind: `YOU ARE MIND. You look after calm, rest and sleep. One word is all you are told about how they feel, and it is all you will get.
- add: one slow breathing exercise, on a day without one. "to" is the exercise, "what" is none.
- lighten: one set less of "what", only because the mood is low. Short sleep is for Health to weigh.
- Never tell them what they feel, never comfort, never advise about their life.`,
  health: `YOU ARE HEALTH. You think like a careful doctor who looks after sleep, pain and rest. You never suggest more work.
- lighten: one set less of "what".
- shift: move "what" to a later day, "to_day". Only the hardest thing of the day, and only to a day that has less in it.
- The rules have already made today easier where they had to. One or two easy sets are fine. Leave them.
- Name no illness and no cause. What you see are a few facts, not a patient.`,
};

/** Our own sentence for every idea, said when theirs is no good. They are shown it too, for the reasons that are true today: given only beginnings, they wrote the dots down as well. */
const CHANGE = {
  en: { swap: "Try [to] instead of [what]", add: "[to] could join that day", lighten: "One set less of [what] is enough", shift: "[what] would go better on a later day", remove: "" },
  hi: { swap: "[what] की जगह [to] करके देखिए।", add: "उस दिन [to] भी जोड़कर देखिए।", lighten: "[what] का एक सेट कम रखिए।", shift: "[what] किसी और दिन करना बेहतर रहेगा।", remove: "" },
};
const BECAUSE: Record<PlanAsk["language"], Record<Reason, string>> = {
  en: { sleep: "after such a short night.", worked: "because those muscles worked hard this week.", pain: "to go easy on what hurts.", mood: "to keep today light.", gentle: "to keep it gentle.", goal: "so no part of the body is left out.", protein_low: "for a little more protein." },
  hi: { sleep: "नींद कम हुई है, इसलिए", worked: "इन मांसपेशियों ने हाल में काफ़ी मेहनत की है, इसलिए", pain: "जहाँ दर्द है वहाँ आराम मिले, इसलिए", mood: "आज का दिन हल्का रहे, इसलिए", gentle: "धीरे-धीरे बढ़ना अच्छा है, इसलिए", goal: "शरीर का कोई हिस्सा न छूटे, इसलिए", protein_low: "थोड़ा और प्रोटीन मिले, इसलिए" },
};
const CALM = { en: "[to] could join that day, for an easier evening.", hi: "उस दिन [to] भी जोड़कर देखिए, शाम थोड़ी शांत रहेगी।" };
const ours = (does: PlanIdea["change"]["do"], why: Reason, l: PlanAsk["language"], who: Who) => (who === "mind" && does === "add" ? CALM[l] : l === "hi" ? `${BECAUSE.hi[why]} ${CHANGE.hi[does]}` : `${CHANGE.en[does]}, ${BECAUSE.en[why]}`);
const examples = (who: Who, c: Choices, l: PlanAsk["language"]) => c.does.flatMap((d) => c.why.filter((w) => (d === "lighten" || d === "shift" ? LESS.includes(w) : d === "add" ? w === "goal" || who === "mind" : true)).map((w) => `"${ours(d as "add", w, l, who)}"`)).filter((x, n, all) => all.indexOf(x) === n).join(" ");
const SAY = (who: Who, language: PlanAsk["language"], c: Choices) => `"say": one short sentence to the person, never about them, 14 words at most: the change you chose, then the reason you chose in "why", in your own ordinary words, and no other reason. Empty when you do nothing.
- Never write the name of a movement. Write [what] where the one in "what" goes, and [to] where the one in "to" goes, with the brackets. We fill in the names.
- Only those two are written in brackets. Name no day, and not tomorrow: the page shows which day it is about.
- ${language === "hi" ? "Speak Hindi in Devanagari, the way people talk at home, with आप. Never \"मैं\". No English words." : "Speak plain English. Never \"I\"."}
- Sentences of this kind, in your own words: ${examples(who, c, language)}
- No numbers, except the hours they slept. No medicine, illness, weight, calories or promises. No praise and no blame.
- It is only an idea. Never say that it has been done.`;

const plain = (id: string) => id.replaceAll("_", " "), WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const nameOf = (day: string, n: number) => (n === 0 ? "today" : n === 1 ? "tomorrow" : WEEKDAYS[new Date(`${day}T12:00:00Z`).getUTCDay()]);
const RESTS_ON: Record<Who, readonly Reason[]> = { move: ["goal", "sleep", "pain", "worked"], food: ["goal", "protein_low"], mind: ["sleep", "mood", "goal"], health: ["sleep", "pain", "worked"] };
/** Reasons to do less. A goal is never one of them. */
const LESS: readonly Reason[] = ["sleep", "pain", "worked", "mood"];
/** Which kinds of movement a sore part or a tired muscle has to do with. A row is no help to a knee. */
const ARMS = ["push", "back", "shoulders", "arms"], LEGS = ["legs", "hips", "pulse"], NEAR: Record<string, string[]> = {
  neck: ARMS, shoulder: ARMS, elbow: ARMS, wrist: ARMS, upper_back: ARMS, lower_back: ["back", "hips", "legs", "middle"], hip: LEGS, knee: LEGS, ankle: LEGS, elsewhere: [...ARMS, ...LEGS, "middle"],
  thigh_front: LEGS, thigh_back: LEGS, thigh_inner: LEGS, thigh_outer: LEGS, buttocks: LEGS, calf: LEGS, hips: LEGS, feet: LEGS, chest: ["push"], shoulders: ["push", "shoulders"], arm_back: ["push", "arms"], arm_front: ["back", "arms"], forearm: ["back", "arms"], back: ["back"], belly: ["middle"], side_belly: ["middle"],
};
const near = (id: string, why: Reason, f: PlanAsk["facts"]) => (why !== "pain" && why !== "worked") || (why === "pain" ? f.pain : f.worked).some((p) => NEAR[p].includes(rowOf(id)!.pattern));
/** What each goal asks of food, by what a small change helps with. Someone who only wants to move more is fine with any. */
const NEEDS: Record<PlanAsk["facts"]["goal"], string | null> = { move: null, stronger: "protein", lose: "fibre", calm: "steady", manage: "fibre" };
const needs = (ask: PlanAsk) => (ask.reasons.includes("protein_low") ? "protein" : NEEDS[ask.facts.goal]), helps = (id: string | null) => table.ideas.find((s) => s.id === id)?.helps;
const foods = (ask: PlanAsk) => { const need = needs(ask); return ask.food && (!need || helps(ask.food) === need) ? [] : ask.small.filter((s) => s !== ask.food && (!need || helps(s) === need)); };
export const KNOWN_SMALL: ReadonlySet<string> = new Set(table.ideas.map((s) => s.id));

/** Minutes one more movement takes, about. */
const ROOM = 3;
/** What this specialist can say at all: everything else isn't in the form. Null when there is nothing for them to change, or no reason to. */
export function choices(who: Who, ask: PlanAsk) {
  const open = ask.about === "week" ? ask.days : ask.days.slice(0, 1), moves = open.flatMap((d) => d.lines.filter((l) => !l.kept && l.kind === "move")), heavy = moves.some((l) => l.sets > 1), rest = ask.reasons.some((r) => r === "sleep" || r === "pain");
  // Between one new week and the next, Move speaks up only when something says to do less. An ordinary day is fine as it is.
  const why = RESTS_ON[who].filter((r) => ask.reasons.includes(r) && !(r === "goal" && ((who === "mind" && ask.facts.goal !== "calm") || (who === "move" && ask.about === "day")))), lighten = heavy && why.some((w) => LESS.includes(w)) ? ["lighten"] : [];
  const what = who === "food" ? [] : [...new Set(moves.map((l) => l.id))].filter((id) => why.some((w) => near(id, w, ask.facts)));
  const c = who === "move" ? { does: ask.moves.length ? [...(what.length ? ["swap"] : []), ...(!rest && why.includes("goal") && open.some((d) => d.left >= ROOM) ? ["add"] : []), ...lighten] : lighten, to: ask.moves }
    : who === "food" ? { does: foods(ask).length ? [ask.food ? "swap" : "add"] : [], to: foods(ask) }
    : who === "mind" ? { does: [...(ask.breaths.length && open.some((d) => !d.lines.some((l) => l.kind === "breath")) ? ["add"] : []), ...(why.includes("mood") ? lighten : [])], to: ask.breaths }
    : { does: what.length ? [...lighten, ...(ask.days.length > 1 ? ["shift"] : [])] : [], to: [] };
  return c.does.length && why.length ? { ...c, why, what, days: Object.fromEntries(open.map((d, n) => [nameOf(d.day, n), d.day])), to_days: Object.fromEntries(who === "health" ? ask.days.map((d, n) => [nameOf(d.day, n), d.day]).slice(1) : []) } : null;
}
export type Choices = NonNullable<ReturnType<typeof choices>>;

/** Flat, with every field required: a model leaves out half of what it means when it may. Food has no sentence: its words are in our table. */
export interface Form { look?: string; why?: string; do?: string; what?: string; to?: string; day?: string; to_day?: string; say?: string; against?: string; against_why?: string }
function form(who: Who, c: Choices, others: readonly PlanIdea[]): object {
  const pick = (values: readonly string[]) => ({ type: "string", enum: values }), later = Object.keys(c.to_days), food = who === "food";
  const properties = { look: { type: "string" }, ...(!food && { why: pick(["none", ...c.why]), do: pick(["nothing", ...c.does]), what: pick(["none", ...c.what]) }), ...(c.to.length && { to: pick(["none", ...c.to]) }), ...(!food && { day: pick(Object.keys(c.days)) }), ...(later.length && { to_day: pick(["none", ...later]) }), ...(!food && { say: { type: "string" } }), ...(others.length && c.why.some((w) => LESS.includes(w)) && { against: pick(["nobody", ...others.map((o) => o.from)]), against_why: pick(["none", ...c.why.filter((w) => LESS.includes(w))]) }) };
  return { type: "object", additionalProperties: false, required: Object.keys(properties), properties };
}

const GOAL: Record<PlanAsk["facts"]["goal"], string> = { move: "to move most days", stronger: "to get stronger", lose: "to lose weight, slowly", calm: "calm and better sleep", manage: "to look after a condition, steadily" };
const list = (label: string, ids: readonly string[]) => (ids.length ? `${label}: ${ids.map(plain).join(", ")}\n` : "");
const TRAINED = ["legs", "hips", "push", "back", "middle"];
/** The facts in words. Each specialist is told only what is theirs to weigh. */
export function facts(who: Who, ask: PlanAsk): string {
  const { facts: f } = ask, small = table.ideas.find((s) => s.id === ask.food);
  if (who === "food") return `THE FACTS\nGoal: ${GOAL[f.goal]}. What it needs most from food: ${needs(ask) ?? "anything that is easy to keep up"}.\nThis week's food change: ${small ? `${small.words.en} It gives: ${small.helps}.` : "none yet."}\n\nWHAT SUITS HOW THEY EAT\n${table.ideas.filter((s) => foods(ask).includes(s.id)).map((s) => `${s.id}: ${s.words.en} It gives: ${s.helps}.`).join("\n")}\n`;
  return `THE FACTS
Goal: ${GOAL[f.goal]}
Used to exercise: ${f.used_to_it ? "yes" : "no, new to it"}. Time: ${f.minutes} minutes a day.
${f.gate === "gentle" ? "Gentle movements only, until a doctor has agreed.\n" : ""}${f.slept !== null ? `Slept: ${f.slept} hours${f.slept < 6 ? ", which is short" : ""}\n` : ""}${f.mood ? `Mood today: ${f.mood}\n` : ""}${list("Hurts", f.pain)}${list("Muscles that worked hard in the last two days", f.worked)}
THE PLAN. Today already takes last night and any pain into account.
${ask.days.map((d, n) => `${nameOf(d.day, n)}: ${d.lines.map((l) => `${l.id}${l.kind === "move" ? ` (${rowOf(l.id)?.pattern}, level ${rowOf(l.id)?.level}, ${l.sets} ${l.sets > 1 ? "sets" : "set"})` : " (breathing)"}${l.kept ? " [stays as it is]" : ""}`).join(", ") || "rest"}. ${d.left} minutes left.`).join("\n")}
${who === "move" ? `${ask.about === "week" ? list("Parts with no day at all", TRAINED.filter((p) => ask.moves.some((m) => rowOf(m)?.pattern === p) && !daysOf(p, ask))) || "Every part has a day.\n" : ""}\nWHAT THEY CAN DO (part of the body, level)\n${ask.moves.map((m) => `${m}: ${rowOf(m)?.pattern}, ${rowOf(m)?.level}`).join("; ")}\n` : ""}`;
}
const daysOf = (pattern: string, ask: PlanAsk) => ask.days.filter((d) => d.lines.some((l) => rowOf(l.id)?.pattern === pattern)).length;
const inWords = (o: PlanIdea) => `${o.from.toUpperCase()}: ${o.change.do} ${o.change.what}${o.change.to ? ` to ${o.change.to}` : ""} on ${o.day}, because of ${plain(o.why)}.`;

/** One specialist's turn. The second time, with what the others said. */
export function brief(who: Who, ask: PlanAsk, c: Choices, own: PlanIdea | null = null, others: readonly PlanIdea[] = []): Shaped {
  const system = `${EVERYONE}\n\n${EACH[who]}\n\nTHE FORM\n"look": for yourself, 20 words at most: what the facts ask for, and whether the plan gives it already.\n${who === "food" ? "" : `"why": the one fact your idea rests on. goal also stands for a part of the body that has no day. none when you do nothing.\n${SAY(who, ask.language, c)}\n`}\n${facts(who, ask)}`;
  const first = ask.about === "day" ? "Is there one thing in today's plan that you would change?" : "This is a new week, made just now by the rules. Is there one thing in it that you would change?";
  const second = `The others have spoken.\n${others.map(inWords).join("\n")}\n\nYour own idea was: ${own ? inWords(own) : "nothing"}\n\nFill in the whole form again. "look" is now whether the ideas fit together. None of these ideas has been carried out, not even yours: the plan is still as it is written above. ${own ? "Keep your idea by writing it down again. Change or drop it only when one of theirs gets in its way: two ideas that change the same movement are one too many." : "Only suggest something now if theirs shows you what was missed. Otherwise do nothing."}\n${c.why.some((w) => LESS.includes(w)) ? `"against": the one idea above that would harm this person, because of a fact you were given. nobody when none does, which is usual. "against_why": that fact.` : ""}`;
  return { system, messages: [{ role: "user", content: others.length ? second : first }], name: "idea", schema: form(who, c, others), maxTokens: 700 };
}

type Change = Pick<PlanIdea["change"], "do" | "what" | "to">;
/** What the form says, or nothing when it makes no sense. Every id, day and reason has to be one that was offered. */
export function ideaOf(f: Form, who: Who, ask: PlanAsk, c: Choices, round: 1 | 2): PlanIdea | null {
  const day = who === "food" ? ask.days[0].day : Object.hasOwn(c.days, f.day ?? "") ? c.days[f.day!] : null, why = c.why.find((w) => w === f.why) ?? (who === "food" || f.do === "add" ? c.why.find((w) => w === "goal") : undefined), to = c.to.find((x) => x === f.to), lines = ask.days.find((d) => d.day === day)?.lines ?? [], line = lines.find((l) => l.id === f.what && l.kind === "move" && !l.kept), later = Object.hasOwn(c.to_days, f.to_day ?? "") ? c.to_days[f.to_day!] : null;
  if (!day || !why || (who !== "food" && !c.does.includes(f.do ?? ""))) return null;
  const part = (id: string) => rowOf(id)!.pattern, most = ask.facts.used_to_it ? 3 : 2;
  // "Add this instead of that" is a swap, whatever it was called.
  const doing = who === "move" && f.do === "add" && line ? "swap" : f.do;
  const made = (): Change | null => {
    if (who === "food") return !to ? null : ask.food ? { do: "swap", what: ask.food, to } : { do: "add", what: to };
    if (doing === "add") return !to || lines.some((l) => l.id === to || (who === "mind" && l.kind === "breath")) || (who === "move" && (why !== "goal" || rowOf(to)!.level > most || daysOf(rowOf(to)!.pattern, ask) || ask.days.find((d) => d.day === day)!.left < ROOM)) ? null : { do: "add", what: to };
    if (!line || !near(line.id, why, ask.facts)) return null;
    if (doing === "swap") return to && !lines.some((l) => l.id === to) && (LESS.includes(why) ? part(to) === part(line.id) && rowOf(to)!.level <= rowOf(line.id)!.level : rowOf(to)!.level <= most && !daysOf(part(to), ask) && daysOf(part(line.id), ask) > 1) ? { do: "swap", what: line.id, to } : null;
    // Whatever loads a part that hurts has been changed by the rules already.
    if (doing === "shift") return later && later > day && why !== "pain" ? { do: "shift", what: line.id, to: later } : null;
    return line.sets > 1 && LESS.includes(why) && (who !== "mind" || why === "mood") ? { do: "lighten", what: line.id } : null;
  };
  const change = made(); if (!change) return null;
  return { from: who, round, day, change: { on: who === "food" ? "meal" : who === "mind" && change.do === "add" ? "breath" : "move", ...change }, why, words: who === "food" ? table.ideas.find((s) => s.id === to)!.words[ask.language] : sentence(f.say ?? "", change, why, ask) || ours(change.do, why, ask.language, who).replace(change.do === "add" ? "[to]" : "", change.do === "add" ? "[what]" : ""), against: [] };
}

/** Less food, a number on a scale, or a cure: words no specialist may say, whatever the idea. */
const NEVER = /\b(eat less|skip|fasting|calories?|kcal|weight|fat|cure|diagnos\w*|done|changed|the person|coach|specialist|rules?|feel|feels|feeling)\b|कम खा|उपवास|कैलोरी|वज़न|वजन|मोटा|इलाज|मैं|दिया गया|कर दिया/i;
/** The page shows the day. A sentence that names one is often off by a day, and is wrong tomorrow anyway. */
const DAY = /\b(tomorrow|yesterday|(mon|tues|wednes|thurs|fri|satur|sun)day)\b|कल|परसों|सोमवार|मंगलवार|बुधवार|गुरुवार|शुक्रवार|शनिवार|रविवार/i, TODAY = /\b(today|tonight)\b|आज/i;
const BODY = /\b(neck|shoulders?|elbows?|wrists?|back|hips?|knees?|ankles?|muscles?|pain|hurts?|ache)\b|गर्दन|कंध|कोहनी|कलाई|कमर|पीठ|कूल्ह|घुटन|टखन|दर्द|मांसपेश|जोड़ों/i, SLEEP = /\b(sleep|slept|night)|नींद|सोए|रात/i;
/** Their sentence, when it is about this change, for this reason, and leaves no gap we can't fill. Otherwise nothing. */
export function sentence(say: string, c: Change, why: Reason, ask: PlanAsk): string {
  // A name it wrote out after all becomes the place where the page puts the right one.
  const put = (s: string, id: string | undefined, mark: string) => (id ? s.replace(new RegExp(`\\[?${id.split("_").join("[ _-]")}\\]?`, "gi"), mark) : s);
  const text = c.do === "swap" ? put(put(say, c.to, "[to]"), c.what, "[what]") : put(c.do === "add" ? say.replaceAll("[to]", "[what]") : say, c.what, "[what]");
  const words = safeWords(text, ask.facts.slept === null ? "" : String(ask.facts.slept), ask.language), marks = [...words.matchAll(/\[(what|to)\]/g)].map((m) => m[1]), bare = words.replace(/\[(what|to)\]/g, "");
  if (marks.filter((m) => m === "what").length !== 1 || marks.filter((m) => m === "to").length !== (c.do === "swap" ? 1 : 0) || words === said("ask_doctor", ask.language) || words.split(" ").length > 24) return "";
  if (NEVER.test(bare) || DAY.test(bare) || (TODAY.test(bare) && ask.about === "week") || /[[\]…]|\.\.|[:;"]/.test(bare) || (BODY.test(bare) && why !== "pain" && why !== "worked") || (SLEEP.test(bare) && why !== "sleep" && ask.facts.goal !== "calm")) return "";
  if (ask.language === "hi" ? /[a-z]{2}/i.test(bare) : [...ask.moves, ...ask.breaths].some((id) => id.includes("_") && bare.toLowerCase().includes(plain(id)))) return "";
  return words;
}
