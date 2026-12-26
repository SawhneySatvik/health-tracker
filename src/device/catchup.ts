import type { Entry } from "@taal/store";
import { addDays } from "@taal/store";
import { BACK, HearBack, LONGEST_TALK, PIECE, ReadBack, type DayAsk, type HearAsk, type ReadAsk } from "@/catchup-turn";
import type { LogLine } from "@/home-turn";
import { wav } from "@/voice/wav";

export const RATE = 16_000;
/** What the speech finder looks at in one go: 32 thousandths of a second. */
export const FRAME = 512;
const frames = (seconds: number) => Math.round((seconds * RATE) / FRAME);
const TALKS = 0.5, QUIET = 0.35;
/** A little sound is kept around the words, or the first and last letters are lost. */
const PAD = frames(0.32), A_WORD = frames(0.1);
/** After this much talk a pause this long ends the piece. A longer pause ends a shorter one, so that what was said first is checked for danger soon. */
const CUTS: [number, number][] = [[frames(8), frames(0.6)], [frames(3), frames(1.2)]];
/** Nobody paused: the quietest moment of the last eight seconds. */
const LOOK_BACK = frames(8), SMOOTH = 4;

const joined = (all: Float32Array[]) => { const out = new Float32Array(all.reduce((n, f) => n + f.length, 0)); let at = 0; for (const f of all) { out.set(f, at); at += f.length; } return out; };

/** Cuts a long recording into pieces that one call can hold. Silence is left out, and two minutes is the end. */
export class Cutter {
  private held: Float32Array[] = []; private loud: number[] = []; private spoken = 0; private last = -1; private all = 0;
  constructor(private out: (samples: Float32Array) => void) {}
  /** True once two minutes are full. */
  get full() { return this.all >= frames(LONGEST_TALK); }

  push(frame: Float32Array, talks: number) {
    if (this.full) return;
    this.all++; this.held.push(frame.slice()); let sum = 0; for (const v of frame) sum += v * v; this.loud.push(sum / frame.length);
    if (talks >= TALKS || (talks >= QUIET && this.last === this.held.length - 2 && this.last >= 0)) { this.spoken++; this.last = this.held.length - 1; }
    if (this.last < 0) { if (this.held.length > PAD) this.drop(1); return; }
    const quiet = this.held.length - 1 - this.last;
    if (this.spoken < A_WORD) { if (quiet > PAD) this.reset(); return; }
    if (CUTS.some(([talk, pause]) => this.last >= talk && quiet >= pause)) return this.cut(Math.min(this.held.length, this.last + 1 + PAD));
    if (this.held.length >= frames(PIECE) - 1) this.cut(this.quietest());
  }
  /** What is left, once the person is done. */
  end() { if (this.spoken >= A_WORD) this.cut(Math.min(this.held.length, this.last + 1 + PAD)); this.reset(); }

  private quietest(): number {
    let best = this.held.length, least = Infinity;
    for (let i = this.held.length - LOOK_BACK; i < this.held.length - SMOOTH; i++) { const s = this.loud.slice(i, i + SMOOTH).reduce((a, b) => a + b, 0); if (s < least * 0.999) { least = s; best = i + SMOOTH / 2; } }
    return best;
  }
  private cut(at: number) {
    this.out(joined(this.held.slice(0, at)));
    const goes_on = this.last >= at; this.drop(at); this.last = goes_on ? this.last : -1; this.spoken = goes_on ? this.last + 1 : 0;
  }
  private drop(n: number) { this.held.splice(0, n); this.loud.splice(0, n); this.last -= this.last < 0 ? 0 : n; }
  private reset() { this.held = []; this.loud = []; this.spoken = 0; this.last = -1; }
}

export type Heard = HearBack | { is: "lost" | "offline" };
export interface Shown { /** What has come back so far, in order. */ words: string; waiting: number; /** Pieces whose sound is still here because they didn't get through. */ failed: number; stopped: { is: "danger"; sign: string } | { is: "resting" } | null }
/** How much of what came before goes along, so that a sentence cut in two is still checked whole. */
const TAIL = 200;

/** The pieces, one after another. The first danger stops all of it: nothing more is sent, and no word is given back. */
export class Pieces {
  private all: { sound: Float32Array | null; words: string | null; failed: boolean }[] = []; private running: Promise<void> | null = null; private closed = false; private stopped: Shown["stopped"] = null;
  constructor(private send: (sound: Float32Array, before: string) => Promise<Heard>, private told: () => void) {}
  get shown(): Shown {
    const over = this.stopped?.is === "danger";
    return { words: over ? "" : this.all.map((p) => p.words).filter(Boolean).join(" "), waiting: this.stopped ? 0 : this.all.filter((p) => p.sound && !p.failed).length, failed: this.all.filter((p) => p.failed).length, stopped: this.stopped };
  }
  add(sound: Float32Array) { if (this.stopped || this.closed) return; this.all.push({ sound, words: null, failed: false }); this.told(); this.go(); }
  /** Sends the ones that didn't get through once more. */
  again() { for (const p of this.all) p.failed = false; if (this.stopped?.is === "resting") this.stopped = null; this.told(); this.go(); }
  async done() { while (this.running) await this.running; }
  close() { this.closed = true; this.all = []; }
  private go() { this.running ??= this.run().finally(() => { this.running = null; if (!this.closed && !this.stopped && this.all.some((p) => p.sound && !p.failed)) this.go(); }); }
  private async run() {
    for (let k = this.next(); k >= 0; k = this.next()) {
      const p = this.all[k], h = await this.send(p.sound!, (this.all[k - 1]?.words ?? "").slice(-TAIL)).catch((): Heard => ({ is: "lost" }));
      if (this.closed) return;
      if (h.is === "danger") { this.stopped = h; this.all = []; } else if (h.is === "resting") { this.stopped = { is: "resting" }; p.failed = true; }
      else if (h.is === "heard") { p.words = h.words; p.sound = null; } else p.failed = true;
      this.told();
    }
  }
  private next() { return this.stopped || this.closed ? -1 : this.all.findIndex((p) => p.sound && !p.failed); }
}

const post = async <T>(body: BodyInit, shape: { parse(x: unknown): T }, signal: AbortSignal | undefined, json = false): Promise<T | { is: "lost" | "offline" | "resting" }> => {
  if (!navigator.onLine) return { is: "offline" };
  try {
    const r = await fetch("/api/catchup", { method: "POST", body, ...(json && { headers: { "content-type": "application/json" } }), signal: AbortSignal.any([AbortSignal.timeout(29_000), ...(signal ? [signal] : [])]) });
    if (!r.ok) return { is: ((await r.json().catch(() => ({}))) as { resting?: string }).resting ? "resting" : "lost" };
    return shape.parse(await r.json());
  } catch { return { is: navigator.onLine ? "lost" : "offline" }; }
};
export function hearPiece(sound: Float32Array, ask: HearAsk, signal?: AbortSignal): Promise<Heard> {
  const form = new FormData(); form.set("ask", JSON.stringify(ask)); form.set("sound", new Blob([wav(sound)], { type: "audio/wav" })); return post(form, HearBack, signal);
}
export const readTold = (ask: ReadAsk, signal?: AbortSignal): Promise<ReadBack | { is: "lost" | "offline" }> => post(JSON.stringify(ask), ReadBack, signal, true);

/** Days gone by with nothing written down, as far back as catching up goes and never before the first day. */
export function emptyDays(entries: readonly Entry[], first: string, today: string): string[] {
  const full = new Set(entries.filter((e) => !e.gone && e.kind !== "unread").map((e) => e.day));
  return Array.from({ length: BACK }, (_, n) => addDays(today, n - BACK)).filter((d) => d >= first && !full.has(d));
}

const MINUTES = [10, 15, 20, 30, 45, 60], HOURS = [3, 4, 5, 6, 7, 8, 9];
/** What can be tapped to answer a question. With `n`, a number of minutes or hours that was missing. Empty when only words would do. */
export function answers(ask: DayAsk): { words?: string; n?: number; lines: LogLine[] }[] {
  if (ask.choices?.length) return ask.choices;
  const { rest } = ask, line = (kind: string, happened_at: string, data: Record<string, unknown>): LogLine[] => [{ kind, data, happened_at, time: "part", sure: "said", piece: ask.piece }];
  return rest?.kind === "workout" ? MINUTES.map((n) => ({ n, lines: line("workout", rest.happened_at, { name: rest.name, minutes: n, sets: 0 }) })) : rest?.kind === "sleep" ? HOURS.map((n) => ({ n, lines: line("sleep", rest.happened_at, { hours: n }) })) : [];
}
