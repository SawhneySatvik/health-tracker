// Live test, one real call for each task named. It spends credits, so it does nothing unless you name a task:
//   pnpm smoke                     lists the tasks and what each should cost
//   pnpm smoke coach safety        runs those two
import { readFileSync } from "node:fs";
import { capsFrom, createRouter, FileBudget, RouterError, type Result, type Talk, type Trace } from "../packages/sarvam-router/src/index.ts";

const budget = new FileBudget(".ledger/ledger.json", capsFrom(process.env));
const r = createRouter({ apiKey: process.env.SARVAM_API_KEY, budget });
const me = { visitor: "owner", purse: "building" as const };
const LINE = "Aaj bench press kiya, chalis kilo, teen set.";
const ASK = "नीचे जाते समय घुटने कहाँ रखूँ?";
const voice = { language: "hi" as const, voice: "shubh_enhi_companion", backup: "shubh" };
const short = (v: unknown) => JSON.stringify(v).slice(0, 220);

/** Some tests need sound, so they first ask Bulbul for some. That costs a little more. */
const say = async () => {
  const s = await r.speak(LINE, me, voice);
  return { bytes: new Uint8Array(Buffer.from(s.value.base64, "base64")), mime: "audio/mpeg", seconds: 6 };
};
const shape = { name: "log", schema: { type: "object", additionalProperties: false, required: ["exercise", "kilos", "sets"], properties: { exercise: { type: "string" }, kilos: { type: "number" }, sets: { type: "integer" } } } };
const said = [{ role: "user" as const, content: LINE }];
const talk: Talk = {
  system: "You are a gym coach teaching a squat. First move the body with a tool, then answer in one short sentence in the person's language.",
  messages: [{ role: "user", content: ASK }],
  tools: [
    { name: "show", description: "Moves the 3D body to one moment of the squat.", parameters: { type: "object", additionalProperties: false, required: ["moment"], properties: { moment: { type: "string", enum: ["stand", "go_down", "bottom", "come_up"] }, view: { type: "string", enum: ["front", "side", "back"] } } } },
    { name: "hold", description: "Keeps the body still.", parameters: { type: "object", properties: {} } },
  ],
};

/** Reads a stream to its end. Shows how the pieces came, which no single number does. */
async function drain<E extends { is: string }>(stream: AsyncIterable<E>, show: (pieces: E[]) => unknown): Promise<Result<unknown>> {
  const pieces: E[] = [];
  for await (const e of stream) pieces.push(e);
  const { trace } = pieces.pop() as unknown as { trace: Trace };
  return { value: show(pieces), trace };
}

const TESTS: Record<string, { about: number; run: () => Promise<Result<unknown>> }> = {
  converse: { about: 0.02, run: () => drain(r.converse(talk, me), (all) => ({ words: all.map((e) => (e.is === "text" ? e.text : "")).join(""), calls: all.flatMap((e) => (e.is === "call" ? [e.call] : [])), pieces: all.length })) },
  json: { about: 0.02, run: () => r.converseJson(talk, me) },
  stream: { about: 0.1, run: () => drain(r.speakStream(ASK, voice, me), (all) => {
    const sound = all.flatMap((e) => (e.is === "sound" ? [e] : []));
    // A real wave crosses zero often and isn't all noise. If the bytes were the wrong way round, the jumps would be huge.
    const first = Buffer.concat(sound.map((e) => e.bytes)), jumps = Array.from({ length: Math.min(20_000, first.length / 2 - 1) }, (_, i) => Math.abs(first.readInt16LE(i * 2 + 2) - first.readInt16LE(i * 2)));
    return { pieces: sound.length, seconds: sound.reduce((n, e) => n + e.seconds, 0), starts: first.subarray(0, 4).toString("latin1"), usualJump: jumps.reduce((a, b) => a + b, 0) / jumps.length };
  }) },
  coach: { about: 0.01, run: () => r.coachReply({ system: "You are a gym coach. Answer in one short sentence.", messages: said }, me) },
  structure: { about: 0.05, run: () => r.structureLog({ system: "Turn what the person said into data.", messages: said, ...shape }, me) },
  safety: { about: 0.01, run: () => r.checkSafety(LINE, { emergency: { type: "noul", instructions: "Does the person describe a medical emergency?" } }, me) },
  embed: { about: 0.01, run: async () => { const x = await r.embed(["bench press"], me); return { ...x, value: `${x.value[0]!.length} numbers` }; } },
  speak: { about: 0.1, run: async () => { const x = await r.speak(LINE, me, voice); return { ...x, value: `${x.value.base64.length} characters of sound` }; } },
  hear: { about: 0.15, run: async () => r.hear(await say(), me, { words: ["bench press"] }) },
  dictate: { about: 0.15, run: async () => r.catchUp(await say(), me) },
  translate: { about: 0.1, run: () => r.translate("Rest your chest for two days.", "ta", me, "en") },
  transliterate: { about: 0.1, run: () => r.transliterate("आज आराम करो", "hi", "en", me) },
  language: { about: 0.01, run: () => r.detectLanguage(LINE, me) },
  // Uses the photo or page named in SMOKE_FILE, so nothing personal is ever picked up by accident.
  document: { about: 0.5, run: () => r.readDocument({ bytes: new Uint8Array(readFileSync(process.env.SMOKE_FILE!)), mime: process.env.SMOKE_FILE!.endsWith(".pdf") ? "application/pdf" : "image/jpeg" }, 1, me) },
};

const names = process.argv.slice(2);
if (!names.length) {
  for (const [name, t] of Object.entries(TESTS)) console.log(`${name.padEnd(14)} about ${t.about} credits`);
  console.log("\nVoice cloning, dubbing, phone calls and the weekly agent are left out: they need consent, a clip, or an agent made first.");
  process.exit(0);
}
if (!process.env.SARVAM_API_KEY) { console.error("No key found. Put SARVAM_API_KEY in .env first."); process.exit(1); }

let failed = 0;
for (const name of names) {
  const t = TESTS[name];
  if (!t) { console.error(`${name}: no such test`); failed++; continue; }
  const before = (await budget.spent()).total;
  try {
    const { value, trace } = await t.run();
    const first = trace.firstMs === undefined ? "" : ` (first piece ${trace.firstMs} ms)`;
    console.log(`PASS  ${name}  ${trace.model}${trace.fallback ? " (fallback)" : ""}  ${trace.ms} ms${first}  ${((await budget.spent()).total - before).toFixed(4)} credits  ${trace.requestId ?? ""}\n      ${short(value)}`);
  } catch (e) {
    failed++;
    console.log(`FAIL  ${name}  ${e instanceof RouterError ? `${e.reason} ${e.info.status ?? ""} ${e.info.code ?? ""} ${e.info.requestId ?? ""}` : (e as Error).message}`);
  }
}
const { total, today } = await budget.spent();
console.log(`\nCounted so far: ${total.toFixed(3)} of ${budget.caps.total}. Today while building: ${today.building.toFixed(3)} of ${budget.caps.perDay.building}`);
process.exit(failed ? 1 : 0);
