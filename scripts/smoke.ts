// Live test, one real call for each task named. It spends credits, so it does nothing unless you name a task:
//   pnpm smoke                     lists the tasks and what each should cost
//   pnpm smoke coach safety        runs those two
import { readFileSync } from "node:fs";
import { createRouter, FileLedger, RouterError, type Result } from "../packages/sarvam-router/src/index.ts";

const ledger = new FileLedger(".ledger/ledger.json");
const r = createRouter({ apiKey: process.env.SARVAM_API_KEY, ledger });
const me = { visitor: "owner", owner: true as const };
const LINE = "Aaj bench press kiya, chalis kilo, teen set.";
const short = (v: unknown) => JSON.stringify(v).slice(0, 160);

/** Some tests need sound, so they first ask Bulbul for some. That costs a little more. */
const say = async () => {
  const s = await r.speak(LINE, me, { language: "hi", voice: "shubh_enhi_companion", backup: "shubh" });
  if (s.trace.sample) throw new Error("The router is in sample mode.");
  return { bytes: new Uint8Array(Buffer.from(s.value.base64, "base64")), mime: "audio/mpeg", seconds: 6 };
};
const shape = { name: "log", schema: { type: "object", additionalProperties: false, required: ["exercise", "kilos", "sets"], properties: { exercise: { type: "string" }, kilos: { type: "number" }, sets: { type: "integer" } } } };
const said = [{ role: "user" as const, content: LINE }];

const TESTS: Record<string, { about: number; run: () => Promise<Result<unknown>> }> = {
  coach: { about: 0.01, run: () => r.coachReply({ system: "You are a gym coach. Answer in one short sentence.", messages: said }, me) },
  structure: { about: 0.05, run: () => r.structureLog({ system: "Turn what the person said into data.", messages: said, ...shape }, me) },
  safety: { about: 0.01, run: () => r.checkSafety(LINE, { emergency: { type: "noul", instructions: "Does the person describe a medical emergency?" } }, me) },
  embed: { about: 0.01, run: async () => { const x = await r.embed(["bench press"], me); return { ...x, value: `${x.value[0]!.length} numbers` }; } },
  speak: { about: 0.1, run: async () => { const x = await r.speak(LINE, me, { language: "hi", voice: "shubh_enhi_companion", backup: "shubh" }); return { ...x, value: `${x.value.base64.length} characters of sound` }; } },
  hear: { about: 0.15, run: async () => r.hear(await say(), me) },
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
if (r.mode === "sample") { console.error("No key found. Put SARVAM_API_KEY in .env first."); process.exit(1); }

let failed = 0;
for (const name of names) {
  const t = TESTS[name];
  if (!t) { console.error(`${name}: no such test`); failed++; continue; }
  const before = ledger.spent;
  try {
    const { value, trace } = await t.run();
    const good = !trace.sample;
    if (!good) failed++;
    console.log(`${good ? "PASS" : "SAMPLE, NOT LIVE"}  ${name}  ${trace.model}${trace.fallback ? " (fallback)" : ""}  ${trace.ms} ms  ${(ledger.spent - before).toFixed(4)} credits  ${trace.requestId ?? ""}\n      ${short(value)}`);
  } catch (e) {
    failed++;
    console.log(`FAIL  ${name}  ${e instanceof RouterError ? `${e.reason} ${e.info.status ?? ""} ${e.info.code ?? ""}` : (e as Error).message}`);
  }
}
console.log(`\nCounted so far: ${ledger.spent.toFixed(3)} of ${ledger.caps.total}`);
process.exit(failed ? 1 : 0);
