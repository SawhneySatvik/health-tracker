"use client";
// Joins a session to the real world: the live body, the browser's sound, and our server.
import { isFixed } from "@taal/rules";
import { taught, linesFor, type Taught } from "./lines.ts";
import { shownNow } from "../screens/shell/languages.ts";
import type { Part } from "./parts.ts";
import { inExample } from "../device/example.ts";
import { pieces } from "./pieces.ts";
import type { Home, Needs, Session } from "./session.ts";

type Lines = Record<string, string>;
const kept: Partial<Record<Taught, Promise<Lines>>> = {};
/** Which of the coach's lines come with the app. */
const recordings = (l: Taught) => (kept[l] ??= fetch(`/lines/${l}/index.json`).then((r) => (r.ok ? (r.json() as Promise<Lines>) : {})).catch((): Lines => { delete kept[l]; return {}; }));
/** Where to get a line as sound: the file that came with the app, or else our server. Every danger line comes with the app, so it is heard with no signal too. Our server is never asked for one: null then. */
export async function sounds(shown: Taught = shownNow()): Promise<(words: string, l: Taught) => string | null> {
  const wanted = [...new Set<Taught>(["en", "hi", shown])], files: Partial<Record<Taught, Lines>> = Object.fromEntries(await Promise.all(wanted.map(async (l) => [l, await recordings(l)])));
  return (w, l) => (files[l]?.[w] ? `/lines/${l}/${files[l][w]}` : isFixed(w) ? null : `/api/line/${l}?w=${encodeURIComponent(w)}`);
}

export interface Live { session: Session; /** Gets a movement's lines before they are needed. */ ahead(part: Part): void }
/** Must be called from a tap, or phones refuse the sound. `what` is one movement for a lesson, or the parts of a workout. */
export async function live(o: Omit<Needs, "voice" | "ears" | "ask" | "recorded" | "reps" | "home"> & { reps?: number }, what: string | Part[]): Promise<Live> {
  const [{ Session, Mouth, Ears, askCoach }, url] = await Promise.all([pieces(), sounds()]);
  let mouth!: InstanceType<typeof Mouth>, home: Home | null = null;
  const l: Taught = taught(o.language) ? o.language : "en", wanted: string[] = []; let busy = 0;
  // Three at a time, in the order they will be said.
  const next = () => { while (busy < 3 && wanted.length) { const at = url(wanted.shift()!, l); if (!at) continue; busy++; void mouth.ready(at).finally(() => { busy--; next(); }); } };
  const session = new Session({ reps: 5, ...o, ask: askCoach, voice: (done) => (mouth = new Mouth(done)), ears: (on) => new Ears(on), recorded: url, home: () => home }, what);
  // Nobody waits for a voice from home. If its sounds are late, the lesson goes on without them.
  if (!inExample()) void import("@/device/lent").then((m) => m.lentHome(l, (name, sound) => mouth.have(name, sound))).then((h) => { home = h; }, () => {});
  return { session, ahead(part) { const card = o.cards[l]?.[part.move] ?? o.cards.en![part.move]; if (card) { wanted.push(...linesFor(card, part, l)); next(); } } };
}
