import "server-only";
import { danger, help, LIBRARY, makeWeek, minutesFor, noFacts, readDose, canDo, worksOn, type Dose, type Item, type Person } from "@taal/rules";
import { wholeSetup, type Screen } from "@taal/store";
import { CONDITIONS, Kit, type Card } from "@taal/cards";
import { z } from "zod";
import en from "../../../content/words/en.json";
import { TAUGHT } from "@/screens/shell/languages.ts";
import { OPEN_MOVES } from "@/screens/shell/preview.ts";
import { card, cards } from "@/server/cards.ts";

/**
 * What an agent in Sarvam's Cowork may ask Taal for: a week, a list of movements, or how one is done. It speaks MCP.
 * It only reads what Taal knows. It has no way to a person's record, it calls no model, and it keeps and logs nothing that was said.
 */
const HOME = "https://taal-health.vercel.app";
const BODY = CONDITIONS.slice(CONDITIONS.indexOf("neck"), CONDITIONS.indexOf("ankle") + 1) as [string, ...string[]];
const word = (key: string) => (en as Record<string, string>)[key];

const said = z.string().trim().min(1).max(1000).describe("What the person asked for, in their own words and language, not shortened or translated. Taal looks for signs of danger in it.");
const language = z.enum(TAUGHT as unknown as [string, ...string[]]).default("en").describe("The person's language.");
const place = z.enum(["home", "gym", "outside"]).default("home");
const equipment = z.array(Kit).max(8).default([]).describe("What they have. A wall, a chair and a mat are counted on at home.");

const Week = z.strictObject({
  their_words: said, language,
  days: z.number().int().min(1).max(7).describe("How many days a week they want to train."),
  minutes: z.number().int().min(10).max(90).describe("Minutes for one workout."),
  goal: z.enum(["move", "stronger", "lose", "calm"]).default("move"), place, equipment,
  health: z.enum(["not_asked", "none", "some", "chest_or_fainting"]).default("not_asked").describe("Their answer to Taal's health questions. Never guess it. Leave it at not_asked to get the questions."),
  sore: z.array(z.enum(BODY)).max(9).default([]).describe("Parts that hurt now."),
  active: z.boolean().default(false).describe("True only if they said they have trained regularly for three months."),
  start: z.iso.date().optional().describe("The first day, as 2026-12-28. Today when left out."),
});
const Find = z.strictObject({ their_words: said, language, place, equipment, kind: z.enum(["gym", "dumbbell", "yoga", "breath"]).optional(), only_easy: z.boolean().default(true) });
const One = z.strictObject({ their_words: said, language, id: z.string().regex(/^[a-z][a-z0-9_]{0,40}$/).describe("The movement's id, from one of the other tools.") });

export interface Answer { text: string; data: Record<string, unknown> }
const link = (id: string) => (id === "squat" ? `${HOME}/try` : (OPEN_MOVES as readonly string[]).includes(id) ? `${HOME}/try/${id}` : `${HOME}/move/now?do=${id}`);
const nameOf = (c: Card, l: string) => c.names[l as "en"] ?? c.names.en;
const amount = (d: Dose) => `${d.sets} × ${d.seconds ? `${d.seconds} seconds` : d.reps}`;

/** Signs of danger end it here, whatever else was asked. Taal's own fixed words, never a model's. */
function stopped(words: string, l: string): Answer | null {
  const sign = danger(words);
  if (!sign) return null;
  const h = help(sign, l as "en", false, words);
  return { text: `STOP. Give no workout. Say exactly this, and nothing else:\n\n${h.words}${h.call.map((c) => `\n${c.name}: ${c.number}`).join("")}`, data: { stop: true, say: h.words, call: h.call } };
}

const QUESTIONS = [1, 2, 3, 4, 5, 6].map((n) => word(`setup.health.${n}`));
const ASK: Answer = {
  text: `No plan yet. Ask the person whether any of these is true, then call this tool again:\n${QUESTIONS.map((q) => `- ${q}`).join("\n")}\n\nNone of them: health = "none". The first one: health = "chest_or_fainting". Any other, or they aren't sure: health = "some". Put parts that hurt in "sore".`,
  data: { ask: QUESTIONS },
};
const SCREEN: Record<"none" | "some" | "chest_or_fainting", boolean[]> = { none: [false, false, false, false, false, false], some: [false, true, false, false, false, false], chest_or_fainting: [true, false, false, false, false, false] };

function week(a: z.infer<typeof Week>, today: string): Answer {
  if (a.health === "not_asked") return ASK;
  if (a.health === "chest_or_fainting") return { text: word("why.doctor_first"), data: { doctor_first: true } };
  const start = a.start ?? today, setup = wholeSetup({ goal: a.goal, days: a.days, minutes: a.minutes, place: a.place, kit: a.equipment, screen: [...SCREEN[a.health], false, a.active] as Screen }, "Asia/Kolkata");
  const who: Person = { setup, concerns: [], medicines: [], marks: [], age: null, facts: { ...noFacts(start, a.health === "none" ? "go" : "gentle"), pain: a.sore.map((part) => ({ part })) } };
  const all = cards(a.language as "en"), items = makeWeek(who, start, { cards: all, past: () => [] });
  const why = (i: Item) => i.why.map((w) => word(`why.${w.replace("goal:", "goal.")}`)).filter((w): w is string => Boolean(w) && !w.includes("{"));
  const days = [...new Set(items.map((i) => i.day))].map((day) => {
    const mine = items.filter((i) => i.day === day);
    return {
      day, minutes: minutesFor(mine, all),
      movements: mine.flatMap((i) => { const d = readDose(i.what), c = d && all.find((x) => x.id === d.id); return c ? [{ id: c.id, name: nameOf(c, a.language), amount: amount(d!), lesson: link(c.id) }] : []; }),
      walk_minutes: Number(mine.find((i) => i.kind === "walk")?.what.split(" ")[1] ?? 0), why: [...new Set(mine.flatMap(why))],
    };
  });
  const lines = days.map((d) => `${d.day}\n${[...d.movements.map((m) => `- ${m.name}, ${m.amount}: ${m.lesson}`), ...(d.walk_minutes ? [`- A walk, ${d.walk_minutes} minutes`] : []), ...(d.movements.length || d.walk_minutes ? [] : ["- Rest"])].join("\n")}`);
  const care = ["The first time, Taal asks ten short questions before most lessons open.", ...(a.health === "some" ? [word("why.gentle")] : []), "Stop if anything hurts sharply. Taal is not a medical app, and no doctor or trainer has checked this plan."];
  return { text: `${lines.join("\n\n")}\n\n${care.join("\n")}`, data: { days, care } };
}

function find(a: z.infer<typeof Find>): Answer {
  const found = cards(a.language as "en").filter((c) => LIBRARY[c.id] && (!a.kind || c.group === a.kind) && canDo(c, a.place, a.equipment) && (!a.only_easy || LIBRARY[c.id].level === 1)).slice(0, 30)
    .map((c) => ({ id: c.id, name: nameOf(c, a.language), goal: c.goal, works: worksOn(c).map((m) => m.replaceAll("_", " ")), lesson: link(c.id) }));
  return { text: found.length ? found.map((m) => `- ${m.name} (${m.id}): ${m.goal} ${m.lesson}`).join("\n") : "Nothing fits that. Try other equipment, or only_easy = false.", data: { movements: found } };
}

function one(a: z.infer<typeof One>): Answer {
  const c = card(a.id, a.language as "en");
  if (!c) return { text: "Taal has no movement with that id. Use find_movements first.", data: { missing: true } };
  const steps = c.moments.map((m) => c.say[m.id].action!), mistakes = c.mistakes.map((m) => ({ looks: m.looks, fix: m.fix }));
  const careful = [...new Set([...c.not_today, ...c.caution.map((x) => x.who)])].map((x) => x.replaceAll("_", " "));
  return { text: `${nameOf(c, a.language)}\n${steps.map((s, i) => `${i + 1}. ${s}`).join("\n")}\n\nCommon mistakes:\n${mistakes.map((m) => `- ${m.looks} ${m.fix}`).join("\n")}\n\nTake care, or leave it out, with: ${careful.join(", ") || "nothing listed"}.\nSee it on the body, and interrupt it: ${link(c.id)}`, data: { id: c.id, steps, mistakes, careful, lesson: link(c.id) } };
}

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const tool = <T extends z.ZodType<{ their_words: string; language: string }>>(name: string, title: string, description: string, shape: T, run: (a: z.infer<T>) => Answer) => ({
  name, title, description, shape, run: (a: unknown): Answer => { const x = shape.parse(a); return stopped(x.their_words, x.language) ?? run(x); },
});
export const TOOLS = [
  tool("plan_week", "Plan a week", "Makes a week of workouts with Taal's own rules: days, minutes, equipment, health answers and sore parts. Each movement has a link to a 3D lesson. Call it with health = not_asked first, to get the health questions.", Week, (a) => week(a, today())),
  tool("find_movements", "Find movements", "Lists movements Taal can teach, by place, equipment and kind.", Find, find),
  tool("explain_movement", "Explain a movement", "The steps of one movement, its common mistakes, who should take care, and a link to the lesson.", One, one),
];
const listed = TOOLS.map(({ name, title, description, shape }) => ({ name, title, description, inputSchema: z.toJSONSchema(shape, { io: "input", target: "draft-7" }), annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false } }));

const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const RULES = `Taal plans and teaches workouts. Pass on what the person said as their_words, unchanged. Never guess a health answer. If a tool says STOP, say only its words. Don't add movements, amounts or medical advice of your own. Keep every lesson link. It is not a medical app.`;
const Ask = z.object({ jsonrpc: z.literal("2.0"), id: z.union([z.string(), z.number()]).optional(), method: z.string().max(100), params: z.record(z.string(), z.unknown()).optional() });
export type Reply = { jsonrpc: "2.0"; id: string | number | null } & ({ result: unknown } | { error: { code: number; message: string } });
const wrong = (id: string | number | null, code: number, message: string): Reply => ({ jsonrpc: "2.0", id, error: { code, message } });

/** One message in, one answer out. Null for a message that wants none. */
export function reply(message: unknown): Reply | null {
  const read = Ask.safeParse(message);
  if (!read.success) return wrong(null, -32600, "That isn't a JSON-RPC request.");
  const { id, method, params } = read.data;
  if (id === undefined) return null;
  const ok = (result: unknown): Reply => ({ jsonrpc: "2.0", id, result });
  if (method === "initialize") return ok({ protocolVersion: VERSIONS.find((v) => v === params?.protocolVersion) ?? VERSIONS[1], capabilities: { tools: {} }, serverInfo: { name: "taal", title: "Taal", version: "1.0.0" }, instructions: RULES });
  if (method === "ping") return ok({});
  if (method === "tools/list") return ok({ tools: listed });
  if (method !== "tools/call") return wrong(id, -32601, "Taal doesn't know that method.");
  const t = TOOLS.find((x) => x.name === params?.name);
  if (!t) return wrong(id, -32602, "Taal has no tool with that name.");
  try { const a = t.run(params?.arguments ?? {}); return ok({ content: [{ type: "text", text: a.text }], structuredContent: a.data }); }
  // Which fields are wrong, never what was in them.
  catch (e) { if (!(e instanceof z.ZodError)) throw e; return ok({ isError: true, content: [{ type: "text", text: `These need another look: ${[...new Set(e.issues.map((i) => i.path.join(".") || (i.code === "unrecognized_keys" ? "a field Taal doesn't know" : "the arguments")))].join(", ")}.` }] }); }
}
