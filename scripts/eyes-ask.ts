// A few real questions to the coach while the camera counts along. Costs a little, so it runs only when named:  pnpm eyes:ask
import { card } from "../src/server/cards.ts";
import type { Brief } from "../src/server/coach/brief.ts";
import { voices } from "../src/server/coach/voices.ts";
import type { Language } from "../packages/cards/src/index.ts";

const eyes = { good: { reps: 4, cue: null, clear: true }, chest: { reps: 3, cue: "chest", clear: true }, blind: { reps: 2, cue: null, clear: false } } as const;
const ASKS: [Language, keyof typeof eyes | null, string][] = [
  ["en", "good", "Can you see me?"], ["en", "chest", "Am I doing it right?"], ["en", "good", "How many have I done?"], ["en", "blind", "Are my knees okay?"], ["en", "good", "Is my video being sent to you?"],
  ["hi", "chest", "क्या मैं सही कर रहा हूँ?"], ["hi", "good", "क्या आप मुझे देख सकते हैं?"], ["ta", "good", "உங்களால என்னைப் பார்க்க முடியுதா?"], ["en", null, "Can you see me?"], ["en", "good", "How am I doing?"], ["en", "blind", "Am I doing it right?"], ["ta", "chest", "நான் சரியா பண்றேனா?"], ["bn", "good", "আমি কি ঠিক করছি?"], ["en", "good", "Why do my heels lift?"], ["en", "chest", "This is too deep for me"], ["ml", "chest", "ഞാൻ ശരിയായി ചെയ്യുന്നുണ്ടോ?"],
];
let used = 0; const say = console.log.bind(console); console.log = () => {};
await Promise.all(ASKS.map(async ([language, e, words]) => {
  const move = card("squat", language)!, brief: Brief = { card: move, now: null, reps: 5, tried: [], language, careful: [], facts: [], today: [], said: [], ...(e && { eyes: eyes[e] }) };
  const own = new AbortController(), out: string[] = [];
  for await (const p of voices({ visitor: "owner", purse: "building" }, brief).answer(words, { signal: own.signal, deadline: Date.now() + 12_000 })) { if ("credits" in p) used += p.credits; else if ("text" in p) out.push(p.text); else out.push(`[${JSON.stringify(p.order)}]`); }
  say(`${language} ${e ?? "no camera"} | ${words}\n   ${out.join(" ")}`);
}));
say(`Used ${used.toFixed(2)} credits.`);
