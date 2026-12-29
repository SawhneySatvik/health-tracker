import "server-only";
import { generateRequestDetails, getVapidHeaders } from "web-push";
import { ABOUT_MOVING } from "@/buddy/lists.ts";
import { server } from "@/server/buddy/door.ts";
import { SWITCHES } from "@/switches.ts";
import type { Ask } from "@taal/store/limits";
import { isPlace } from "./places.ts";
import { notice, type Message } from "./words.ts";

/** Whom a push service writes to when something is wrong with what we send. */
const SITE = "https://taal-health.vercel.app";
let tried = "", works = false;
/** A mistake in our own settings would look like a broken address, and take everyone's away. So they are tried once, without sending anything. Our log hears that they are wrong, never what they are. */
function sound(k: { subject: string; publicKey: string; privateKey: string }): boolean {
  const all = Object.values(k).join(" "); if (all === tried) return works; tried = all;
  try { getVapidHeaders("https://fcm.googleapis.com", k.subject, k.publicKey, k.privateKey, "aes128gcm"); works = true; } catch { works = false; console.error(JSON.stringify({ at: "push", step: "keys", reason: "wrong" })); }
  return works;
}
/** Our pair of keys, or null when notifications aren't set up here, or not rightly. */
export function keys(): { subject: string; publicKey: string; privateKey: string } | null {
  const { TAAL_PUSH_PUBLIC_KEY: publicKey, TAAL_PUSH_PRIVATE_KEY: privateKey, TAAL_PUSH_CONTACT: contact } = process.env;
  if (!publicKey || !privateKey) return null;
  const k = { subject: contact && /^(mailto:|https:\/\/)./.test(contact) ? contact : SITE, publicKey, privateKey };
  return sound(k) ? k : null;
}

type How = "sent" | "gone" | "no" | "later" | "lost";
/** What the worker gets. One about moving says so in its tag, and the worker takes that off again: it shows no such one to somebody who was told to be still in the meantime. */
const packed = (m: Message) => { const n = notice(m), moves = m.kind === "workout" || m.kind === "back" || (m.kind === "nudge" && ABOUT_MOVING.some((w) => w === m.what)); return JSON.stringify(moves ? { ...n, tag: `${n.tag}.moves` } : n); };
/** One notification. The words are locked for that one device before they leave. No redirect is followed: it could lead anywhere. */
async function send(m: Message, vapidDetails: NonNullable<ReturnType<typeof keys>>): Promise<How> {
  if (!isPlace(m.endpoint)) return "gone";
  let d; try { d = generateRequestDetails({ endpoint: m.endpoint, keys: { p256dh: m.p256dh, auth: m.auth } }, packed(m), { vapidDetails, TTL: m.seconds, urgency: m.kind === "medicine" || m.kind === "workout" ? "high" : "normal", timeout: 0 }); }
  catch { return "gone"; } // Its own keys are broken, so nothing could ever be locked for it.
  try {
    const r = await fetch(d.endpoint, { method: "POST", headers: d.headers as Record<string, string>, body: new Uint8Array(d.body!), redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(6_000) });
    void r.body?.cancel().catch(() => {});
    return r.ok ? "sent" : r.status === 404 || r.status === 410 ? "gone" : r.status === 429 || r.status >= 500 ? "later" : "no";
  } catch { return "lost"; }
}

const AT_ONCE = 25;
/** Sends what was claimed, and tells the database what became of it. What was refused is given back to the caller, who decides when to report it. */
async function sendAll(ask: Ask, all: Message[], k: NonNullable<ReturnType<typeof keys>>): Promise<{ count: Record<How, number>; refused: object[] }> {
  const count = { sent: 0, gone: 0, no: 0, later: 0, lost: 0 }, refused: object[] = [];
  for (let i = 0; i < all.length; i += AT_ONCE) {
    const told = await Promise.all(all.slice(i, i + AT_ONCE).map(async (m) => ({ address: m.address, kind: m.kind, key: m.key, how: await send(m, k) })));
    for (const t of told) count[t.how]++;
    const back = (t: { how: How }) => t.how === "no" || t.how === "later"; refused.push(...told.filter(back));
    const rest = told.filter((t) => !back(t)); if (rest.length) await ask("push_done", { results: rest });
  }
  return { count, refused };
}
const giveBack = async (ask: Ask, refused: object[]) => { if (refused.length) await ask("push_done", { results: refused }); };

/** One nudge, to whoever may hear it now. At night nothing goes out, and the morning's round finds it. */
export async function pushNudge(nudge: string): Promise<void> {
  const k = keys(), ask = server(); if (!SWITCHES.push || !SWITCHES.buddy || !k || !ask) return;
  await giveBack(ask, (await sendAll(ask, (await ask("push_nudge", { nudge })) as Message[], k)).refused);
}

/** Says that something calls the round every minute. Only then can a workout or a medicine come at its time. */
export const onTime = () => process.env.TAAL_ON_TIME === "yes";
/** Everything that is due, a hundred of each sort at a time, for as long as there is time. What was refused is given back only at the end, or this round would try it again and again. */
export async function round(ask: Ask, k: NonNullable<ReturnType<typeof keys>>, patience = 24_000): Promise<Record<How, number>> {
  const until = Date.now() + patience, count = { sent: 0, gone: 0, no: 0, later: 0, lost: 0 }, refused: object[] = [];
  try {
    while (Date.now() < until) {
      const due = (await ask("push_due", { on_time: onTime() })) as Message[]; if (!due.length) break;
      // With the buddy switched off nobody hears of theirs. What was claimed counts as said.
      const r = await sendAll(ask, SWITCHES.buddy ? due : due.filter((m) => m.kind !== "nudge" && m.kind !== "quiet"), k); refused.push(...r.refused); for (const h of Object.keys(count) as How[]) count[h] += r.count[h];
    }
  } finally { await giveBack(ask, refused); }
  return count;
}
