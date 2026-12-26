import "server-only";
import { randomBytes } from "node:crypto";
import { after } from "next/server";
import { help, sort } from "@taal/rules";
import { RouterError, type Caller, type Language } from "@taal/sarvam-router";
import { lentWords, type LendBack, type LentLine, type LentVoice } from "@/lend-turn.ts";
import { Unreachable } from "@/server/account.ts";
import { BACKUP, VOICE } from "@/server/coach/voices.ts";
import { database } from "@/server/db.ts";
import { callerOf, router } from "@/server/router.ts";
import { codeOf } from "@/server/who.ts";
import { missing } from "./said.ts";
import type { Reading } from "./ticket.ts";

// A voice from home. The number Sarvam knows it by stays in this file and in the database. No answer, no page and no line of a log holds it.

/** Off until the owner has tried it himself and says so. */
export const lentOpen = () => process.env.TAAL_LENT_VOICE === "on";
/** Counted as the person who is signed in, like all other live talk, in the same purse. */
export const callerFor = (req: Request, id: string): Caller => ({ ...callerOf(req), visitor: codeOf(id), signedIn: true });

async function ask<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const run = database(process.env); if (!run) throw new Unreachable();
  try { return (await run(name, args)) as T; } catch { throw new Unreachable(); }
}
interface Held { id: string; sarvam_id: string; speaker: string; for_whom: string; language: string; given_at: string }
export const voiceOf = (person: string) => ask<{ voice: Held | null; leaving: boolean }>("voice_of", { person });
export const shown = (h: Held): LentVoice => ({ id: h.id, speaker: h.speaker, person: h.for_whom, language: h.language, since: h.given_at });

const note = (what: string, e?: unknown) => { console.error(JSON.stringify({ at: "lend", error: what, ...(e instanceof RouterError && { why: e.reason }) })); };
/** For a deletion nobody in particular pays, and it costs nothing. */
const us = (): Caller => ({ visitor: "lent-voices", purse: process.env.VERCEL ? "public" : "building" });
/** Sarvam's stand-in gives its voices numbers of this kind. It can't delete a real one, so its word counts only for its own. */
const PRETEND = "svc-sample-";
async function deleteAtSarvam(sarvam_id: string): Promise<boolean> {
  try { const { trace } = await router().deleteVoice(sarvam_id, us()); return !trace.sample || sarvam_id.startsWith(PRETEND); } catch (e) { note("a voice still waits to be deleted", e); return false; }
}
/** Asks Sarvam to delete the voices that wait for it. What doesn't work stays marked, and is tried again. */
export async function sweep(): Promise<void> {
  const waiting = await ask<{ id: string; sarvam_id: string }[]>("voices_to_delete", { how_many: 5 });
  await Promise.all(waiting.map(async (v) => { if (await deleteAtSarvam(v.sarvam_id)) await ask("voice_deleted", { voice: v.id }); }));
}
/** Once the answer is sent. Nobody waits for it, and nothing breaks when it fails. */
export function later(run: () => Promise<unknown>) { const quietly = () => run().then(() => {}, () => {}); try { after(quietly); } catch { void quietly(); } }
const swept = globalThis as unknown as { taalSwept?: number };
const OFTEN = 10 * 60_000;
/** Now and then, whoever comes by. So a voice is deleted even when the one who lent it, or the whole account, is gone. */
export function sweepNowAndThen(now = Date.now()) { if (now - (swept.taalSwept ?? 0) < OFTEN || !database(process.env)) return; swept.taalSwept = now; later(sweep); }

/** Silent from this moment, whatever Sarvam says. Waits a little for Sarvam, so that the page can say whether it is gone there too. */
export async function takeBack(person: string, patience = 8_000): Promise<{ voice: null; leaving: boolean }> {
  await ask("drop_voice", { person });
  let clock; await Promise.race([sweep().catch(() => {}), new Promise((done) => { clock = setTimeout(done, patience); })]); clearTimeout(clock);
  return { voice: null, leaving: (await voiceOf(person).catch(() => ({ leaving: true }))).leaving };
}

/** The voice goes with the yes to the account. Silent before this answers, and deleted at Sarvam right after. Without our own key to the database nobody ever had one. */
export async function goWithAccount(person: string) { if (!database(process.env)) return; await ask("drop_voice", { person }); later(sweep); }

/** Listens for the yes. Only when all of it is there is a voice made. The sound is never written anywhere here: it is gone when this ends. */
export async function lend(person: string, r: Reading, sound: { bytes: Uint8Array; seconds: number }, caller: Caller): Promise<LendBack> {
  if (!(await ask<boolean>("use_number", { mark: r.mark, until: new Date(r.until).toISOString() }))) return { no: "old" };
  const clip = { ...sound, mime: "audio/wav" }, language = r.language as Language;
  const { value: { text } } = await router().hear(clip, caller, { language, words: [r.speaker, r.person] });
  const heard = sort(text, language); if (heard.is === "danger") return { danger: help(heard.sign, language, false, text).sign };
  const no = missing(text, r); if (no) return { no };
  let sarvam_id;
  // Sarvam gets the sound and a mark that means nothing. Whose voice it is stays with us.
  try { sarvam_id = (await router().makeVoice(clip, `taal-${randomBytes(8).toString("hex")}`, language, { speaker: r.speaker, agreedAt: new Date().toISOString() }, caller)).value.voiceId; }
  catch (e) { if (e instanceof RouterError && e.reason === "bad_request") { note("no voice could be made of that sound", e); return { no: "sound" }; } throw e; }
  const voice = await keep(person, sarvam_id, r); later(sweep); // An older voice may have to go.
  return { voice };
}
/** A voice we can't write down is one we could forget, so it goes at once. */
async function keep(person: string, sarvam_id: string, r: Reading): Promise<LentVoice> {
  try {
    const id = await ask<string | null>("keep_voice", { person, sarvam_id, speaker: r.speaker, for_whom: r.person, language: r.language, words: r.sentence });
    const { voice } = await voiceOf(person); if (id && voice?.id === id) return shown(voice);
  } catch {
    // The answer may have been lost on its way back, after the voice was kept.
    const { voice } = await voiceOf(person).catch(() => ({ voice: null })); if (voice?.sarvam_id === sarvam_id) return shown(voice);
  }
  if (!(await deleteAtSarvam(sarvam_id))) note("a voice was made at Sarvam that is written down nowhere. Look for it there by its name, which begins with taal-");
  throw new Unreachable();
}

const bytesOf = (base64: string) => new Uint8Array(Buffer.from(base64, "base64"));
export interface Sound { voice: string; mime: string; bytes: Uint8Array<ArrayBuffer> }
/** One of the few lines, in the lent voice. Null when there is none, or none any more. */
export async function sayLine(person: string, line: LentLine, language: string, caller: Caller): Promise<Sound | null> {
  const { voice } = await voiceOf(person); if (!voice) return null;
  try {
    const { value } = await router().speakAs(lentWords(language)!.lines[line], voice.sarvam_id, language as Language, { speaker: voice.speaker, agreedAt: voice.given_at }, caller);
    return { voice: voice.id, mime: value.mime, bytes: bytesOf(value.base64) };
  } catch (e) {
    if (!(e instanceof RouterError) || e.info.status !== 404) throw e;
    // Someone deleted it at Sarvam itself. Then it is gone here too.
    await ask("drop_voice", { person }); later(sweep); return null;
  }
}
/** The coach, in its own voice, says whose voice comes next and that a machine made it. */
export async function sayWhose(person: string, language: string, caller: Caller): Promise<Sound | null> {
  const { voice } = await voiceOf(person); if (!voice) return null;
  const l = language as Language, { value } = await router().speak(lentWords(language)!.whose.replace("{speaker}", () => voice.speaker), caller, { language: l, voice: VOICE[l], backup: BACKUP });
  return { voice: voice.id, mime: value.mime, bytes: bytesOf(value.base64) };
}
