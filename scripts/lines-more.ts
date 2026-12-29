// Records a few of the coach's own lines, by name, in the languages named. It never deletes a recording, which `scripts/lines.ts` may. Spends credits, so it runs only when named:
//   pnpm lines:more count nudge_go,welcome_back en hi    what it would cost, and nothing else
//   pnpm lines:more count tips en hi                     the same for what the camera says to change, one for each movement it corrects
//   pnpm lines:more make nudge_go,welcome_back en hi     records what is missing, stops at TAAL_SPEND credits (8 unless told otherwise)
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { LINES, lineOf, taught, type LineKey, type Taught } from "../src/coach/lines.ts";
import { tipsOf } from "../src/coach/tips.ts";
import { card, ids } from "../src/server/cards.ts";
import { BACKUP, VOICE } from "../src/server/coach/voices.ts";
import { router } from "../src/server/router.ts";
import type { Language } from "../packages/cards/src/index.ts";
import { tidy } from "./tidy.ts";

const [what, names = "", ...rest] = process.argv.slice(2), most = Number(process.env.TAAL_SPEND ?? 8), keys = names.split(",").filter((k): k is LineKey => k in LINES.en.say);
let used = 0;
console.log = ((say) => (...a: unknown[]) => { if (!String(a[0]).startsWith("{")) say(...a); })(console.log);
for (const l of rest.filter((x) => taught(x as Language)) as Taught[]) {
  const dir = `public/lines/${l}`, index = `${dir}/index.json`, kept = JSON.parse(readFileSync(index, "utf8")) as Record<string, string>, name = (w: string) => `${createHash("sha256").update(`${VOICE[l]}:${w}`).digest("hex").slice(0, 12)}.mp3`;
  const tips = names.split(",").includes("tips") ? ids().flatMap((id) => { const c = card(id, l); return c ? tipsOf(c, l) : []; }) : [];
  const missing = [...new Set([...keys.map((k) => lineOf(k, l)), ...tips])].filter((w) => kept[w] !== name(w) || !existsSync(`${dir}/${name(w)}`));
  console.log(`${l}: ${missing.length} to record, about ${(missing.join("").length * 0.002).toFixed(2)} credits`);
  if (what !== "make") continue;
  for (const w of missing) {
    if (used > most) break;
    const { value, trace } = await router().speak(w, { visitor: "owner", purse: "building" }, { language: l, voice: VOICE[l], backup: BACKUP });
    if (trace.fallback || trace.sample) { console.log(`Not kept: another voice answered for "${w.slice(0, 40)}"`); continue; }
    used += trace.credits; writeFileSync(`${dir}/${name(w)}`, tidy(Buffer.from(value.base64, "base64"))); kept[w] = name(w); writeFileSync(index, JSON.stringify(kept, null, 1));
  }
}
if (what === "make") console.log(`Used ${used.toFixed(2)} credits.`);
