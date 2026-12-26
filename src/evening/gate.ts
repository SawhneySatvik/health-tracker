/**
 * The gate between the agent and the speaker. The agent runs on Sarvam's side and answers by itself, so its voice is held here until what the
 * person just said has passed our danger check. It knows nothing of sockets or speakers: things happen, with the time, and it says what to do.
 * When it can't tell, it holds.
 *
 * Sound may go out when all of this is true:
 * - everything the person was heard to say has come back as words. Two ears count: ours, on this device, and Sarvam's.
 * - the newest words, with all they said since the agent last spoke, have passed the check.
 * - nobody is speaking, and it has been quiet for a moment.
 * One pass is good for one piece of the agent's talk. The first greeting needs none, until the person makes a sound.
 */
export type Happened =
  /** A piece of the agent's voice. */
  | { is: "sound"; bytes: Uint8Array; rate: number }
  /** The agent has finished this piece of talk. */
  | { is: "completed" }
  /** The agent's side noticed the person speaking over it. */
  | { is: "interrupt" }
  /** The person's words, as Sarvam wrote them down. Nothing says if they are complete. */
  | { is: "words"; words: string }
  /** Someone started to speak, in the ear of this device or in Sarvam's. */
  | { is: "voice"; ear: Ear }
  /** They stopped, at `at`, which is a little earlier than when the ear was sure of it. */
  | { is: "quiet"; ear: Ear; at?: number }
  /** What became of one check. `unsure`: it couldn't be made. */
  | { is: "checked"; id: number; found: "nothing" | "danger" | "unsure" }
  | { is: "tick" };
export type Ear = "ours" | "theirs";
/** `unheard`: the agent wanted to answer something we have no words for. `silent`: nobody says anything any more. */
export type Why = "unchecked" | "unheard" | "silent" | "time";
export type Do =
  | { do: "play"; bytes: Uint8Array; rate: number }
  /** Silence at the speaker, now. What was waiting there is thrown away. */
  | { do: "hush" }
  | { do: "check"; id: number; words: string }
  | { do: "danger" }
  | { do: "end"; why: Why };

/** A check may take this long, and an answer may wait this long for the person's words. */
export const PATIENCE = 4_000;
/** Two pieces of speech with less than this between them are one: people stop to think. */
export const PAUSE = 1_200;
/** Quiet needed before anything is let out, so words that are still on their way can come first. Longer when the same words came twice: that may be an old message again. */
export const SETTLE = 1_000, SETTLE_TWICE = 2_500;
/** Sound after a silence this long is a new piece of talk, even if nobody said that the last one was over. */
export const GAP = 1_200;
export const SILENT = 20_000;
/** Two minutes at most. It ends a little before, because Sarvam counts whole minutes and closing a slow line takes a moment: 121 seconds would be three. */
export const LONGEST = 115_000;

const plain = (s: string) => s.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();

export class Gate {
  private held: ({ bytes: Uint8Array; rate: number } | "completed")[] = []; private heldAt = 0;
  private greeting = true; /** All that was heard has words. */ private granted = false; private began: number;
  private ears = new Set<Ear>(); private stirred = 0; private lastEnd = -Infinity; private owed = 0; /** Words that came while someone was still speaking. */ private early: { at: number; twice: boolean } | null = null;
  private id = 0; private passed = 0; private wordsAt = 0; private settle = SETTLE;
  private turns: string[][] = []; private answered = true;
  /** When the last sound that was let out is over. */ private playedTo = -Infinity; /** Some of this piece of talk has been let out. */ private begun = false; private passedAt = -Infinity;
  private over: "no" | "ended" | "danger" = "no";

  constructor(now: number) { this.began = now; }

  /** Everything the person said, in the order it came. */
  get told(): string[] { return this.turns.map((t) => t.join(" ")); }
  /** True while an answer can't come yet because words are being checked. */
  get checking(): boolean { return this.over === "no" && this.passed !== this.id; }
  /** They have spoken, and it is the agent's turn: its answer is on its way, or held. */
  get waiting(): boolean { return this.over === "no" && !this.ears.size && (this.checking || this.owed > 0 || this.held.length > 0); }

  step(e: Happened, now: number): Do[] {
    // A check that answers late still counts: danger is danger, even after the talk has ended.
    if (e.is === "checked" && e.found === "danger" && this.over !== "danger") { this.over = "danger"; this.held = []; return [{ do: "hush" }, { do: "danger" }]; }
    if (this.over !== "no") return [];
    switch (e.is) {
      case "sound": return this.sound(e, now);
      case "completed": this.completed(); return [];
      case "voice": return this.voice(e.ear, now);
      case "quiet": this.quiet(e.ear, e.at ?? now); return [];
      // Its queue is empty now, and so is ours. Its ear heard someone, even if ours didn't.
      case "interrupt": { this.held = []; const out = this.voice("theirs", now); this.quiet("theirs", now); return out.some((x) => x.do === "hush") ? out : [{ do: "hush" }, ...out]; }
      case "words": return this.words(e.words, now);
      case "checked":
        // An older one is part of the newest, which is still being looked at.
        if (e.id !== this.id) return [];
        if (e.found === "unsure") return this.end("unchecked");
        this.passed = e.id; this.passedAt = now; return this.flow(now);
      case "tick": return this.tick(now);
    }
  }

  /** `granted` is taken away by every new voice, and comes back only when all that was heard has words. */
  private get open() { return this.greeting || (this.granted && this.passed === this.id); }
  private mayPlay(now: number) { return this.greeting || (this.open && now >= this.lastEnd + this.settle); }

  private sound(s: { bytes: Uint8Array; rate: number }, now: number): Do[] {
    if (this.begun && now > Math.max(this.playedTo, this.passedAt) + GAP) this.spend();
    if (!this.held.length && this.mayPlay(now)) return [this.play(s, now)];
    if (!this.held.length) this.heldAt = now;
    this.held.push(s); return this.flow(now);
  }
  private play({ bytes, rate }: { bytes: Uint8Array; rate: number }, now: number): Do {
    this.begun = true; this.answered = true; this.playedTo = Math.max(this.playedTo, now) + (bytes.length / 2 / rate) * 1000;
    return { do: "play", bytes, rate };
  }
  private completed() { if (this.held.length) this.held.push("completed"); else if (this.begun) this.spend(); }
  private spend() { this.greeting = false; this.granted = false; this.begun = false; }
  /** Lets go of what is held, if it may. All of it came before now, so it answers words that have passed. */
  private flow(now: number): Do[] {
    if (!this.held.length || !this.mayPlay(now)) return [];
    const all = this.held; this.held = [];
    const out = all.flatMap((h) => (h === "completed" ? [] : [this.play(h, now)]));
    if (all.at(-1) === "completed") this.spend();
    return out;
  }

  private voice(ear: Ear, now: number): Do[] {
    const first = !this.ears.size; this.ears.add(ear); this.stirred = now;
    if (!first) return [];
    // The same sentence goes on after a short stop.
    if (this.owed && now - this.lastEnd < PAUSE) this.owed--;
    this.early = null; this.spend(); return this.hush(now);
  }
  private hush(now: number): Do[] { const on = this.playedTo > now; this.playedTo = Math.min(this.playedTo, now); return on ? [{ do: "hush" }] : []; }
  private quiet(ear: Ear, at: number) {
    if (!this.ears.delete(ear)) return;
    this.lastEnd = Math.max(this.lastEnd, at);
    if (this.ears.size) return;
    // Words can be here before the ear is sure that the speaking is over. They count only if nothing was said after them.
    if (this.early && this.early.at >= this.lastEnd) this.settled(this.early.twice); else this.owed++;
    this.early = null;
  }
  private settled(twice: boolean) { this.settle = twice ? SETTLE_TWICE : SETTLE; if (!this.owed && !this.ears.size) this.granted = true; }

  private words(words: string, now: number): Do[] {
    const mine = plain(words); if (!mine) return [];
    const twice = this.turns.flat().some((w) => plain(w) === mine);
    // Sarvam wrote it down, so its ear is done, whether or not it said so.
    this.quiet("theirs", now);
    // An old message again, and nobody was heard to say anything new.
    if (twice && !this.owed && !this.ears.size) return [];
    this.greeting = false;
    if (this.owed) { this.owed--; this.settled(twice); }
    else if (this.ears.size) this.early = { at: now, twice };
    // Nobody was heard: a late message, or the rest of an answer. It is checked, and never opens what wasn't open.
    if (this.answered) { this.turns.push([]); this.answered = false; }
    const turn = this.turns.at(-1)!, before = turn.at(-1);
    if (before !== undefined && ` ${mine} `.startsWith(` ${plain(before)} `)) turn[turn.length - 1] = words; else turn.push(words);
    this.id++; this.wordsAt = now;
    return [...this.hush(now), { do: "check", id: this.id, words: turn.join(" ") }];
  }

  private tick(now: number): Do[] {
    if (now - this.began >= LONGEST) return this.end("time");
    if (this.passed !== this.id && now - this.wordsAt > PATIENCE) return this.end("unchecked");
    // Sarvam's ear said someone began, and never that they stopped.
    if (this.ears.has("theirs") && !this.ears.has("ours") && now - this.stirred > PATIENCE) this.quiet("theirs", now);
    const out = this.flow(now); if (out.length) return out;
    if (this.ears.size || this.passed !== this.id) return [];
    if (this.held.length) return !this.open && now - Math.max(this.heldAt, this.lastEnd) > PATIENCE ? this.end("unheard") : [];
    // A cough, or a door: no words came, and the agent didn't answer it either.
    if (this.owed && now - this.lastEnd > PATIENCE) this.owed = 0;
    return now - Math.max(this.began, this.lastEnd, this.playedTo, this.wordsAt) > SILENT ? this.end("silent") : [];
  }
  private end(why: Why): Do[] { this.over = "ended"; this.held = []; return [{ do: "hush" }, { do: "end", why }]; }
}
