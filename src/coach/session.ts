"use client";
import type { BodyMoment } from "@taal/body";
import type { Card, Command, Language, Order } from "@taal/cards";
import { fixed, help, rowOf, SIGNS, sort, type Call, type Fixed, type Gate, type Sign } from "@taal/rules";
import type { CoachMic, CoachState } from "@/screens/coach/types";
import type { LentLine } from "@/lend-turn";
import type { TurnAsk } from "@/turn";
import type { EarEvents, EarState } from "@/voice/ears";
import type { Player, Tick } from "@/voice/player";
import { wav } from "@/voice/wav";
import type { Asks, Said } from "./ask";
import { countWord, countsRep, leftLine, lineOf, nameOf, numberOf, repLine, taught, type LineKey, type Taught } from "./lines";
import { feltOf, isFlow, playOf, swapped, type Felt, type Part, type SetDone } from "./parts";

// ---- what a session needs. The real ones are the live body, the browser's sound and our server; tests bring their own.
export interface Body {
  readonly player: Player | null;
  play(card: Card, o: { reps: number; sets?: number; rest?: number; hold?: { moment: string; seconds: number } }): void;
  obey(order: Order): void;
  now(): BodyMoment;
  onTick(tell: (t: Tick) => void): () => void;
}
export interface Voice {
  open(): void; add(mime: string, bytes: Uint8Array): void; line(url: string, words?: string, now?: boolean): Promise<boolean>;
  duck(on: boolean): void; louder(up: boolean): void; stop(): void; close(): void; /** Silences only the sounds whose name begins like this. */ hush?(like: string): void;
  readonly busy: boolean; readonly ahead: number; readonly level: number; saying: string;
}
export interface Hearing { open(): Promise<boolean>; listen(): Promise<boolean>; mute(): void; unmute(): void; press(): void; release(): void; close(): void }
/** A voice someone at home has lent, once its sounds are on this device. `whose` is the coach, saying whose it is and that a machine made it. */
export interface Home { speaker: string; language: string; sound(what: LentLine | "whose"): { url: string; words: string; seconds: number } | null }
/** How the names of its sounds begin. */
export const LENT = "lent:";
export interface Needs {
  body: Body; cards: Partial<Record<Language, Record<string, Card>>>; ask: Asks;
  voice: (done: () => void) => Voice; ears: (on: EarEvents) => Hearing;
  /** Where the recording of a line is, if there is one. */
  recorded: (words: string, language: Taught) => string | null;
  reps: number; gate: Gate; language: Language;
  who?: Partial<TurnAsk["who"]>;
  /** May this person be counted into this movement? Without it, only a clear health check allows it. */
  may?: (card: Card) => boolean;
  /** A set was done, or part of one. The page writes it down. */
  onSet?: (done: SetDone) => void;
  /** How the last movement felt, for every set of it. */
  onFelt?: (move: string, felt: Felt) => void;
  onSwap?: (from: string, to: string) => void;
  /** Null until its sounds are here. Nothing ever waits for them. */
  home?: () => Home | null;
}

/** Where the lesson is. `free` is only watching and asking. */
export type Step = "new" | "hello" | "demo" | "your_turn" | "set" | "rest" | "felt" | "free" | "done";
export interface Shown {
  state: CoachState; step: Step; mic: CoachMic; heard: string; reply: string;
  /** What just changed on the body, for the page to put in words. */
  did: { order: Order } | { command: Command } | null;
  calls: readonly Call[]; danger: Sign | null;
  card: Card; moment: string; breath: Card["moments"][number]["breath"]; rep: number; reps: number;
  /** Which movement of the workout this is, from 1, and which set of it. */
  part: number; parts: number; set: number; sets: number;
  /** Seconds of rest left, or of a hold. */
  rest: number; hold: { left: number; of: number } | null; side: "left" | "right" | "both";
  /** The body stands still and waits to be told to go on. */
  waiting: boolean;
  /** The wrong way is on show now. */
  mistake: string | null;
  /** Live talk has reached its limit, or the room is too loud to listen all the time. */
  note: "resting" | "noisy" | null;
  /** Whose lent voice is heard in this lesson, from the moment the coach has said so, and whether it is on. */
  home: { speaker: string; on: boolean } | null;
}

/** One of these has come, so the danger check is over: nothing is sent before it. */
export const CHECKED: ReadonlySet<string> = new Set(["do", "say", "sound", "command", "fill", "lines", "plan", "open", "mood", "remember", "lost", "resting", "end"]);
/** Whether a sign may take the place of the help that is on the screen. Only something worse may. */
export const worse = (sign: Sign, now: Sign | null) => now === null || SIGNS.indexOf(sign) < SIGNS.indexOf(now);

/** After these the set simply goes on. */
const GOES_ON: readonly Command[] = ["slower", "faster", "other_side", "from_the_side", "from_the_front", "how_many_left", "louder", "quieter"];
const quote = (s: string) => `“${s}”`;
/** Silence for a line with no recording: long enough to read it. */
const reading = (words: string) => 700 + words.split(/\s+/).length * 230;
const NOISY = 3;
/** How long "Seen from the side" stays on the screen, whatever is said next. */
const SEEN = 5_000;
/** How long "easy, right, or hard?" waits before the workout goes on without an answer. */
const FELT_WAIT = 9_000;
/** So near the end of a rest, the next set is called out. */
const CALL = 4;

/**
 * One lesson with the coach: teaches, counts, listens, answers, and goes on. It joins the body, the voice and the ears,
 * and knows nothing of React. A new thing said always wins over whatever was going on.
 */
export class Session {
  private voice: Voice; private ears: Hearing; private stops: (() => void)[] = []; private told = new Set<() => void>();
  private card: Card; private language: Language; private run = 0; private stop: AbortController | null = null; private checked = false; private pending = new Set<AbortController>(); private stamp: BodyMoment | null = null;
  private tried: string[] = []; private said: TurnAsk["said"] = []; private recent: { words: string; until: number }[] = []; private echoes = 0; private other = { language: null as Language | null, times: 0 };
  private after: (() => void) | null = null; private timer: ReturnType<typeof setTimeout> | undefined; private wasMoving = false; private closed = false; private lines = 0;
  private now_: Shown;
  /** One movement by itself, or one part, is a lesson. A list of them is a workout: it is logged, and the coach asks how each one felt. */
  private whole: boolean; private parts: Part[]; private at = 0; private counted = 0; private short: number | null = null; private rested = false; private called = false;
  private between: { left: number; at: number } | null = null; private asking: ReturnType<typeof setTimeout> | undefined;

  constructor(private needs: Needs, what: string | Part | Part[]) {
    this.whole = Array.isArray(what);
    this.parts = typeof what === "string" ? [{ move: what, reps: needs.reps, sets: 1, rest: 30, talk: "full" }] : (Array.isArray(what) ? what : [what]).map((x) => ({ ...x }));
    const id = this.parts[0].move;
    this.language = needs.cards[needs.language]?.[id] ? needs.language : "en";
    this.card = needs.cards[this.language]![id];
    this.now_ = { state: "away", step: "new", mic: "off", heard: "", reply: "", did: null, calls: [], danger: null, card: this.card, moment: this.card.moments[0].id, breath: this.card.moments[0].breath, rep: 1, reps: playOf(this.card, this.part).reps, waiting: false, mistake: null, note: null, home: null, part: 1, parts: this.parts.length, set: 1, sets: this.part.sets, rest: 0, hold: null, side: "both" };
    this.voice = needs.voice(() => this.quiet());
    this.ears = needs.ears({ start: this.maybe, sure: this.interrupted, nothing: () => this.voice.duck(false), end: (s) => void this.turn({ sound: wav(s) }), level: (l) => { this.loud = l; }, state: this.mic });
    this.put();
    this.stops.push(needs.body.onTick(this.tick));
  }
  /** The body is showing an answer, not the lesson. The lesson's own lines would talk over it. */
  private answers = false;
  private get part() { return this.parts[this.at]; }
  private get may() { return this.needs.may?.(this.card) ?? this.needs.gate === "go"; }
  private get talks() { return this.voice.busy || this.lines > 0; }
  private put() {
    const { reps, hold } = playOf(this.card, this.part);
    this.needs.body.play(this.card, { reps, sets: this.part.sets, rest: this.part.rest, hold });
    this.counted = 0; this.short = null; this.rested = false; this.called = false; this.between = null;
    // The showing and a flow wait for the words. A rest never ends while someone is talking, or while they asked to wait.
    this.needs.body.player!.wait = () => { const { step, waiting } = this.now_; return step === "rest" ? waiting || Boolean(this.stop) || this.talks : (step === "demo" || (step === "set" && isFlow(this.card))) && this.talks; };
  }

  // ---- for the page
  get shown() { return this.now_; }
  /** One part as it stands now, after any change the coach made. */
  partAt(n: number): Part | undefined { return this.parts[n]; }
  watch = (tell: () => void) => { this.told.add(tell); return () => void this.told.delete(tell); };
  private loud = 0;
  /** How loud it is, 0 to 1: the coach while it speaks, or else the person. */
  level = () => (this.voice.busy ? this.voice.level : this.loud);
  private show(part: Partial<Shown>) { this.now_ = { ...this.now_, ...part }; for (const tell of this.told) tell(); }
  private get l(): Taught { return taught(this.language) ? this.language : "en"; }

  /** Must be called from a tap, or phones refuse the sound. The microphone is asked for here, and nowhere else. */
  begin(listen: boolean) {
    this.voice.open();
    this.show({ state: "arriving" });
    if (listen) void this.listen(); else this.show({ mic: "off" });
  }
  private async listen() { if (await this.ears.open()) await this.ears.listen(); }
  /** The orb has formed. */
  arrived() { if (this.now_.step === "new") this.go("hello"); }

  // ---- a workout: one movement after the other
  private startPart() {
    const { part } = this, card = this.needs.cards[this.language]?.[part.move] ?? this.needs.cards.en![part.move];
    this.card = card; this.tried = []; this.put();
    this.show({ card, moment: card.moments[0].id, breath: card.moments[0].breath, rep: 1, reps: playOf(card, part).reps, part: this.at + 1, set: 1, sets: part.sets, rest: 0, hold: null, side: "both", did: null });
    if (!this.may) return this.go("free");
    const mine = ++this.run, name = nameOf(card, this.l), warm = part.warm && this.at === 0;
    // Learning it is rest enough. Someone who knows it gets the seconds, with the movement shown meanwhile.
    this.between = this.at === 0 || part.talk === "full" ? null : { left: this.parts[this.at - 1].warm ? 8 : part.rest, at: Date.now() };
    this.show({ step: this.between ? "rest" : "demo", waiting: false, mistake: null, rest: this.between ? Math.ceil(this.between.left) : 0 });
    if (this.between) this.loop();
    this.speak(warm ? "warm_up" : this.at === 0 ? "name_only" : "next_move", () => { if (mine !== this.run || this.closed) return; if (this.between) this.idle(); else this.go(part.talk === "counts" ? "set" : "demo"); }, { name }, !this.between && part.talk === "counts" ? this.hello : "whose");
  }
  private nextPart() {
    clearTimeout(this.asking); this.voice.stop(); clearTimeout(this.timer); this.lines = 0; this.after = null;
    if (this.at >= this.parts.length - 1) return this.go("done");
    this.at++; this.startPart();
  }
  /** Writes down what was really done. */
  private log(full: boolean) {
    const { part, card } = this, { reps } = playOf(card, part), f = this.needs.body.player!.frame;
    const much = this.short ?? (full ? reps : this.counted), held = f.hold ? Math.round(f.hold.of - f.hold.left) : null;
    const seconds = part.seconds === undefined ? undefined : full && this.short === null ? part.seconds : held ?? Math.round((part.seconds * much) / reps);
    this.short = null; this.counted = 0;
    if (!this.whole || part.warm || (part.seconds === undefined ? much < 1 : !seconds)) return;
    this.needs.onSet?.({ move: card.id, card_version: card.version, ...(seconds === undefined ? { reps: much } : { seconds }), ...(part.kg && { kg: part.kg }) });
  }
  /** "Easy", "right" or "hard", said or tapped. */
  feel(felt: Felt) {
    if (this.now_.step !== "felt" || this.now_.danger) return;
    this.halt(); clearTimeout(this.asking);
    this.needs.onFelt?.(this.card.id, felt);
    const mine = this.run;
    this.speak(`noted_${felt}`, () => { if (mine === this.run && !this.closed) this.nextPart(); });
  }
  /** Goes on without an answer. */
  private waitForFelt() { clearTimeout(this.asking); this.asking = setTimeout(() => { if (this.now_.step === "felt" && !this.stop && !this.now_.waiting && !this.closed) this.nextPart(); }, FELT_WAIT); }
  /** They have had enough for today. What was done is kept. */
  end() { this.halt(); clearTimeout(this.asking); if (this.now_.step === "set") this.log(false); this.show({ step: "done", waiting: false }); this.leave(); }

  // ---- the lesson
  private go(step: Step) { this.answers = false;
    // A danger sign ends the lesson. Only a new start, asked for by hand, begins another.
    if (this.now_.danger || this.closed) return;
    // Someone with a yes to a health question is never counted in, whichever way the lesson got here.
    if (!this.may && (step === "your_turn" || step === "set")) step = "free";
    const mine = ++this.run;
    this.show({ step, waiting: false, mistake: null, ...(step !== this.now_.step && this.news() && { did: null }) });
    const then = (next: () => void) => () => { if (mine === this.run && !this.closed) next(); };
    if (step === "hello" && this.whole) { const n = this.parts.filter((x) => !x.warm).length; return this.speak(n > 1 ? "hello_many" : "hello_one", then(() => this.startPart()), { n: numberOf(n, this.l) }, "whose"); }
    if (step === "hello") return this.speak("hello", then(() => this.go("demo")), {}, "whose");
    if (step === "demo") { this.show({ state: "speaking" }); return this.needs.body.obey({ do: "show", moment: this.card.moments[0].id, loop: "whole" }); }
    if (step === "your_turn") {
      const { seconds } = this.part, { reps } = playOf(this.card, this.part);
      return this.speak(this.heard(this.card.group === "breath" ? "your_turn_breath" : seconds ? "your_turn_time" : "your_turn"), then(() => this.go("set")), { n: numberOf(seconds ?? reps, this.l) }, this.hello);
    }
    if (step === "rest") { const line = this.rested ? null : this.card.load ? "weights_down" as const : "rest" as const; this.rested = true; this.called = false; return line ? this.speak(line, then(() => this.idle()), {}, "whose") : this.idle(); }
    if (step === "felt") return this.speak("how_was", then(() => { this.idle(); this.waitForFelt(); }));
    if (step === "free") { this.speak(this.heard("watch"), then(() => this.idle())); return this.loop(); }
    if (step === "set") { this.needs.body.player!.carryOn(); return this.idle(); }
    if (step === "done" && this.whole) return this.speak("workout_done", then(() => this.idle()), {}, "well_done");
    if (step === "done" && !this.may) { this.show({ reply: "" }); return this.idle(); }
    if (step === "done") return this.speak(this.part.seconds ? "hold_done" : rowOf(this.card.id)?.pattern === "legs" || !rowOf(this.card.id) ? "all_done" : "workout_done", then(() => this.idle()), { n: numberOf(this.part.reps ?? 1, this.l) }, "well_done");
  }
  private idle() { this.show({ state: "listening" }); }
  /** Nobody is told to say "stop" to a microphone that is off. Then it is a button. */
  private heard<K extends "watch" | "ready" | "your_turn" | "your_turn_time" | "your_turn_breath">(key: K): K | `${K}_tap` { return this.now_.mic === "on" ? key : `${key}_tap`; }

  private tick = (t: Tick) => {
    if (this.now_.danger) return;
    const f = this.needs.body.player!.frame, m = this.card.moments.find((x) => x.id === f.clock.moment)!, { step } = this.now_;
    if (t.tick === "moment") {
      this.show({ moment: m.id, breath: m.breath, rep: f.rep, set: f.set, side: f.clock.side });
      if (step === "demo") return this.part.talk === "full" && !this.answers ? void this.tell(this.card.say[m.id].action!, true) : undefined;
      // The rest is over: the body began the next set by itself.
      if (step === "rest" && !this.between && !f.showing) { this.show({ step: "set", rest: 0, waiting: false, did: null }); this.idle(); }
      if (this.now_.step !== "set" || f.showing) return;
      if (f.hold) return this.beat(lineOf("hold_start", this.l));
      if (this.card.group === "breath") { const key = `breathe_${m.breath}` as LineKey; return m.breath === "easy" ? undefined : this.beat(lineOf(key, this.l)); }
      if (isFlow(this.card)) return void this.tell(this.card.say[m.id].action!, true);
      if (countsRep(this.card, m.id)) return this.fromHome(f, m.seconds) ? undefined : this.beat(repLine(f.rep, f.reps, this.l));
    }
    if (t.tick === "count" && step === "set") {
      if (f.hold) { const left = Math.round(f.hold.of) - (t.n - 1); if (left === 5 && f.hold.of >= 15) this.beat(lineOf("last_five", this.l)); else if (left === Math.floor(f.hold.of / 2) && f.hold.of >= 20) this.beat(lineOf("half_way", this.l)); return; }
      if (this.card.group === "breath" || isFlow(this.card) || countsRep(this.card, m.id)) return;
      const w = countWord(this.card, m.id, t.n, this.l); if (w) this.beat(w);
    }
    if (t.tick === "rep" && step === "set") this.counted++;
    if (t.tick === "side_done" && step === "set") {
      const p = this.needs.body.player!, mine = this.run; p.hold(); this.wasMoving = true; this.short ??= this.counted < f.reps ? this.counted : null;
      this.speak("other_side", () => { if (mine === this.run && !this.closed) { this.wasMoving = false; p.resume(); this.idle(); } });
    }
    if (t.tick === "set_done" && step === "set") this.log(true);
    if (t.tick === "rest") return this.go("rest");
    if (t.tick === "shown") {
      this.show({ mistake: null });
      if (step === "demo") return this.now_.waiting || this.stop ? undefined : this.go("your_turn");
    }
    if (t.tick === "all_done") return !this.whole ? this.go("done") : this.part.warm || this.card.group === "breath" ? this.nextPart() : this.go("felt");
  };
  /** Once a frame. The wrong version turns into the right one inside one showing, without a tick. */
  look() {
    const f = this.needs.body.player?.frame, wrong = f?.mistake ?? null, { step, state, waiting } = this.now_;
    if (wrong !== this.now_.mistake) this.show({ mistake: wrong });
    if (step === "set" || this.now_.hold) { const h = step === "set" && f?.hold ? { left: Math.ceil(f.hold.left), of: f.hold.of } : null; if (h?.left !== this.now_.hold?.left) this.show({ hold: h }); }
    if (step === "rest") this.resting();
    if (step === "free" && f?.phase === "held" && state === "listening" && !waiting && !this.stop && !this.voice.busy) this.loop();
  }
  /** Once a frame while they rest: the seconds, the call, and between two movements the start itself. */
  private resting() {
    const f = this.needs.body.player!.frame, b = this.between, still = this.now_.waiting || Boolean(this.stop), now = Date.now();
    if (b) { if (!still) b.left = Math.max(0, b.left - Math.min(1, (now - b.at) / 1000)); b.at = now; }
    const left = b ? b.left : f.restLeft, whole = Math.ceil(left);
    if (whole !== this.now_.rest) this.show({ rest: whole });
    if (still || this.talks) return;
    if (!this.called && left <= CALL) { this.called = true; const line = lineOf(b ? "name_only" : f.set >= f.sets ? "last_set" : "set_next", this.l, { name: nameOf(this.card, this.l) }); return void this.tell(line, true).then((said) => { if (said && this.met) void this.cheer(this.hello); }); }
    if (b && !left) { this.between = null; this.put(); this.go("set"); }
    // What is being shown between two movements goes round.
    else if (b && f.phase === "held") this.loop();
  }
  /** The whole movement, slowly, with nothing counted. */
  private loop() { this.needs.body.obey({ do: "show", moment: this.card.moments[0].id, loop: "whole", speed: "slow" }); }

  // ---- speaking without a model
  private speak(key: LineKey, then: () => void, blanks: Record<string, string | number> = {}, home?: LentLine | "whose") {
    this.after = then; this.show({ state: "speaking" }); const mine = this.run;
    void this.tell(lineOf(key, this.l, blanks), true).then((said) => { if (said && home && mine === this.run) void this.cheer(home); });
  }
  /** Shows a line and says it. With no recording it stays long enough to be read, and the answer is false. */
  private async tell(words: string, shown: boolean, url = this.needs.recorded(words, this.l)): Promise<boolean> {
    const mine = this.run; this.lines++;
    if (shown) this.show({ reply: words, ...(this.news() && { heard: "", did: null }) });
    this.remember(words);
    const played = url ? await this.voice.line(url, words) : false;
    if (played) { this.lines--; return true; }
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.lines--; if (mine === this.run) this.quiet(); }, reading(words));
    return false;
  }
  /** A word on the beat. Late is worse than never. */
  private beat(words: string) { const url = this.needs.recorded(words, this.l); if (!url || this.voice.ahead > 0.4) return; this.remember(words); void this.voice.line(url, words, true); }
  private remember(words: string) { const now = Date.now(); this.recent = [...this.recent.filter((r) => r.until > now), { words, until: now + 6_000 }]; }
  private saying() { return this.recent.filter((r) => r.until > Date.now()).map((r) => r.words).join(" ").slice(-1200) || undefined; }
  /** The last sound has ended. */
  private quiet() { if (this.closed || this.voice.busy || this.lines > 0 || this.stop) return; const then = this.after; this.after = null; then?.(); }

  // ---- a voice from home
  // It is only ever heard behind the coach's own words, or in the place of the same two words on the beat. What isn't on this device by then is skipped.
  /** The coach has said whose voice it is. Broken off, it has to be said again. */
  private met = false; private metBy = 0; private scared = false;
  private get home() { const h = this.needs.home?.(); return h && h.language === this.l && this.may && !this.scared && this.now_.home?.on !== false ? h : null; }
  /** Nobody is cheered into breathing calmly, or into lying still. */
  private get hello(): LentLine | "whose" { return this.card.group === "breath" || this.card.id === "shavasana" ? "whose" : "hello"; }
  private async lent(what: LentLine | "whose"): Promise<boolean> { const s = this.home?.sound(what); if (!s) return false; this.remember(s.words); return this.voice.line(s.url, s.words, true); }
  private async cheer(what: LentLine | "whose") {
    const mine = this.run, here = () => mine === this.run && !this.closed, h = this.home; if (!h) return;
    if (!this.met) { if (!(await this.lent("whose")) || !here()) return; this.met = true; this.metBy = Date.now() + this.voice.ahead * 1000; this.show({ home: { speaker: h.speaker, on: true } }); }
    if (what !== "whose") await this.lent(what);
  }
  /** The last two reps, called in the place of the coach's own words. One that would run into the next count is left to the coach. */
  private fromHome(f: Player["frame"], seconds: number): boolean {
    const left = f.reps - f.rep, what = left === 0 ? "last_one" : left === 1 && f.reps > 2 ? "one_more" : null, s = what && this.met ? this.home?.sound(what) : null;
    if (!s || this.voice.ahead > 0.4 || (left > 0 && s.seconds > seconds / f.speed + 0.35)) return false;
    void this.lent(what!); return true;
  }
  /** Turns the lent voice off, or on again, for this lesson. The coach goes on. */
  toggleHome() { const { home } = this.now_; if (!home) return; this.show({ home: { ...home, on: !home.on } }); if (home.on) this.voice.hush?.(LENT); }

  // ---- hearing
  private mic = (s: EarState) => this.show({ mic: s === "on" ? "on" : s === "off" || s === "asking" ? "off" : s === "missing" ? "none" : "refused" });
  private maybe = () => { this.stamp = this.needs.body.now(); this.voice.duck(true); };
  private interrupted = () => {
    if (this.now_.danger) return this.voice.duck(false);
    if (["away", "arriving", "leaving"].includes(this.now_.state)) return;
    this.halt();
    this.show({ state: "listening", heard: "", did: null });
  };
  /** Everything stops where it is, so that a false alarm can go on from there. An answer nobody waits for any more is dropped, but never before its danger check is over. */
  private halt() {
    const p = this.needs.body.player!;
    if (Date.now() < this.metBy) { this.met = false; this.metBy = 0; }
    this.fresh = 0; this.run++; if (this.checked) this.stop?.abort(); this.stop = null; this.voice.stop(); clearTimeout(this.timer); this.lines = 0; this.after = null;
    this.wasMoving = p.frame.phase === "moving" || (this.wasMoving && p.frame.phase === "held" && !this.now_.waiting);
    p.hold();
  }
  /** Nobody was speaking after all. */
  private goOn() {
    const { step, waiting } = this.now_;
    if (step === "hello" || step === "your_turn") return this.go(step);
    if (step === "felt") { this.idle(); return this.waitForFelt(); }
    if (step === "demo" && !this.wasMoving && !waiting) return this.go("your_turn");
    if (this.wasMoving) this.needs.body.player!.resume();
    this.wasMoving = false;
    this.show({ state: step === "demo" ? "speaking" : "listening" });
  }
  toggleMic() { if (this.now_.mic === "on") { this.ears.mute(); this.show({ mic: "off" }); } else void this.ears.open().then(async (ok) => { if (ok) { this.show({ mic: "on", note: null }); this.ears.unmute(); await this.ears.listen(); } }); }

  /** Typed, or tapped. Danger and commands are found on this device, so they work with no signal. */
  type(words: string) {
    this.stamp = this.needs.body.now();
    const sorted = sort(words, this.language);
    if (sorted.is === "danger") { this.show({ heard: quote(words) }); return this.danger(sorted.sign, help(sorted.sign, this.language, this.needs.who?.lowersSugar ?? false, words)); }
    if (this.now_.danger) return void this.turn({ words });
    const felt = this.now_.step === "felt" ? feltOf(words) : null;
    if (felt) { this.show({ heard: quote(words) }); return this.feel(felt); }
    if (sorted.is === "command") { this.halt(); this.show({ heard: quote(words) }); return this.command(sorted.command); }
    this.halt(); void this.turn({ words });
  }
  tap(command: Command) { if (this.now_.danger) return; this.halt(); this.show({ heard: "" }); this.command(command); }
  /** "Something's wrong", and which. No model and no signal needed. The help stays on the screen until the person closes it, or something worse comes. */
  danger(sign: Sign, h: { words: string; call: readonly Call[] } = help(sign, this.language, this.needs.who?.lowersSugar ?? false)) {
    if (this.closed || !worse(sign, this.now_.danger)) return;
    this.scared = true; this.halt(); this.ears.mute();
    this.show({ state: "danger", home: null, ...(this.now_.mic === "on" && { mic: "off" as const }), danger: sign, reply: h.words, calls: h.call, did: null, waiting: true, mistake: null });
    this.needs.body.player!.finish();
    // Said in a language we have no recording for: they read it in theirs, and hear it in the screen's.
    const own = this.needs.recorded(h.words, this.l), aloud = own ? h.words : help(sign, this.language, this.needs.who?.lowersSugar ?? false).words, url = own ?? this.needs.recorded(aloud, this.l);
    if (url) void this.voice.line(url, aloud);
  }

  // ---- one turn
  /** On a danger screen people are still heard, but only for another sign: `only`. */
  private async turn(said: Said) {
    if (this.closed) return;
    const only = this.now_.danger !== null, mine = only ? -1 : ++this.run, stop = new AbortController(), here = () => mine === this.run && !this.closed;
    this.pending.add(stop);
    if (!only) { this.stop = stop; this.checked = false; }
    if (!only) this.show({ state: "thinking", reply: "", did: null, ...("words" in said && { heard: quote(said.words) }) });
    const slow = setTimeout(() => { if (here() && this.now_.state === "thinking") { const w = fixed("slow", this.language), url = this.needs.recorded(w, this.l); if (url) void this.voice.line(url, w); } }, 2_000);
    const ask = { language: this.language, card: this.card.id, now: this.stamp, reps: this.now_.reps, tried: this.tried.slice(-80), said: this.said.slice(-8), saying: "sound" in said ? this.saying() : undefined, aloud: true, who: { gate: this.needs.gate, careful: [], conditions: [], lowersSugar: false, ...this.needs.who } };
    let reply = "", order: Order | null = null, any = false, ended = false;
    /** What happens once the last sentence has been said. */
    let then: () => void = () => this.settle(order);
    try {
      for await (const e of this.needs.ask(ask, said, stop.signal)) {
        if (this.closed) return;
        // They have spoken again, or tapped something. The answer is dropped, but a sign in what they said before still counts.
        if (!here() && e.is !== "danger") { if (!CHECKED.has(e.is)) continue; stop.abort(); return; }
        if (here() && CHECKED.has(e.is)) this.checked = true;
        if (e.is !== "end") any = true;
        switch (e.is) {
          case "heard": this.show({ heard: quote(e.words) }); this.said.push({ who: "person", words: e.words.slice(0, 600) }); this.speaks(e.language); this.echoes = 0; { const felt = this.now_.step === "felt" ? feltOf(e.words) : null; if (felt) { stop.abort(); return this.feel(felt); } } break;
          case "command": this.stop = null; return this.command(e.command);
          case "do": order = e.order; this.obey(e.order); break;
          case "say": reply += (reply ? " " : "") + e.words; this.remember(e.words); this.voice.saying = reply; this.show({ state: "speaking", reply }); break;
          case "sound": this.voice.add(e.mime, Uint8Array.from(atob(e.base64), (c) => c.charCodeAt(0))); break;
          case "danger": if (here()) this.stop = null; return this.danger(e.sign as Sign, e);
          case "resting": then = this.failed("resting"); break;
          case "lost": then = this.failed(e.why === "unclear" ? "unclear" : "lost", e.words); break;
          case "end": ended = true; break;
        }
      }
      if (!ended && !reply) { any = true; then = this.failed("only_buttons"); }
    } catch { if (!here()) return; any = true; then = this.failed("only_buttons"); } finally { clearTimeout(slow); this.pending.delete(stop); if (mine === this.run) this.stop = null; }
    if (!here()) return;
    if (!any) return this.echoed();
    if (reply) this.said.push({ who: "coach", words: reply.slice(0, 600) });
    this.after = then;
    // With no sound at all, the words stay up long enough to be read.
    if (!this.voice.busy) { this.lines++; this.timer = setTimeout(() => { this.lines--; if (here()) this.quiet(); }, this.voice.ahead ? 0 : reading(reply)); }
  }
  /** It only heard itself. After a few of those the room is too loud to listen all the time. */
  private echoed() { if (++this.echoes >= NOISY) { this.echoes = 0; this.ears.mute(); this.show({ mic: "off", note: "noisy" }); } this.show({ heard: "" }); this.goOn(); }
  /** Follows them into another language once they have used it twice in a row. */
  private speaks(l: Language) {
    if (l === this.language || !this.needs.cards[l]?.[this.card.id]) { this.other = { language: null, times: 0 }; return; }
    this.other = { language: l, times: this.other.language === l ? this.other.times + 1 : 1 };
    if (this.other.times >= 2) { this.language = l; this.card = this.needs.cards[l]![this.card.id]; this.show({ card: this.card }); }
  }
  /** No answer came. The body stays where it is, and the buttons work. */
  private failed(key: Fixed & ("resting" | "unclear" | "lost" | "only_buttons"), words = fixed(key, this.language)) {
    this.show({ state: "speaking", reply: words, ...(key === "resting" && { note: "resting" as const, mic: "off" as const }) });
    if (key === "resting") this.ears.mute();
    const url = this.needs.recorded(words, this.l); if (url) void this.voice.line(url, words);
    return () => { this.show({ waiting: this.now_.step !== "free" }); this.idle(); };
  }

  private obey(order: Order) {
    const { body } = this.needs;
    if (order.do === "explain") this.tried.push(`${order.moment}:${order.style}`);
    if (order.do === "show") this.tried.push(`${order.moment}:shown`);
    if (order.do === "change") { const next = this.needs.cards[this.language]?.[order.to]; if (!next || (this.needs.may && !this.needs.may(next))) return;
      if (this.now_.step === "set") this.log(false);
      const old = this.card.id; this.parts[this.at] = this.whole ? swapped(this.part, next.id) : { ...this.part, move: next.id }; this.needs.onSwap?.(old, next.id);
      this.card = next; this.tried = []; this.put(); this.show({ card: next, moment: next.moments[0].id, rep: 1, reps: playOf(next, this.part).reps, set: 1, sets: this.part.sets, rest: 0, hold: null });
    }
    else if (order.do !== "carry_on") { this.answers = true; body.obey(order); }
    this.show({ did: { order } });
  }
  /** After an answer: go on, teach the new movement, or wait. */
  private settle(order: Order | null) {
    const { step } = this.now_;
    if (order?.do === "change" && this.card.id === order.to) return this.go(this.may ? "demo" : "free");
    if (step === "free") return this.idle();
    if (!order || order.do === "carry_on" || order.do === "pace" || order.do === "nudge") return this.carryOn();
    this.show({ waiting: true }); this.idle();
  }
  /** On with the lesson, from the rep that was broken off. */
  private carryOn() {
    const { step } = this.now_;
    if (step === "hello" && this.whole) return this.startPart();
    if (step === "hello" || step === "demo" || step === "your_turn") return this.go("your_turn");
    if (step === "set") return this.go("set");
    if (step === "felt") this.waitForFelt();
    this.show({ waiting: false }); this.idle();
  }
  private command(c: Command) {
    const { body } = this.needs, p = body.player!, { step } = this.now_, on = step !== "done";
    this.wasMoving = false; this.was = this.now_.waiting;
    this.fresh = Date.now() + SEEN; this.show({ did: { command: c }, reply: "" });
    switch (c) {
      case "stop": case "wait": this.show({ waiting: on, reply: on ? lineOf(this.heard("ready"), this.l) : "" }); return this.idle();
      // Said during a rest, it means "I'm ready". Said after "wait", it only lets the rest go on.
      case "carry_on": if (step === "rest" && !this.was) this.skipRest(); return this.carryOn();
      case "again": if (step === "done") return this.restart(); this.answers = false; p.again(); this.show({ waiting: step !== "free", state: "showing" }); return this.idle();
      case "slower": case "faster": p.pace(c); break;
      case "other_side": p.otherSide(); break;
      case "from_the_side": p.look("side"); break;
      case "from_the_front": p.look("front"); break;
      case "louder": case "quieter": this.voice.louder(c === "louder"); break;
      case "how_many_left": { const h = p.frame.hold; this.after = () => this.carryOn(); void this.tell(leftLine(step === "rest" ? this.now_.rest : h ? Math.ceil(h.left) : p.left, this.l), true); return; }
      case "next": case "skip":
        if (step === "hello") return this.whole ? this.startPart() : this.go("set");
        if (this.whole && (c === "skip" || step === "set" || step === "felt") && step !== "done") { if (step === "set") this.log(false); return this.nextPart(); }
        if (step === "rest") { this.show({ waiting: false }); this.skipRest(); return this.idle(); }
        if (step === "demo" || step === "your_turn") return this.go("set");
        return this.whole ? undefined : p.finish();
      case "done":
        if (!this.whole) return p.finish();
        if (step !== "set") return this.carryOn();
        this.short = p.frame.hold ? this.counted : Math.max(1, this.counted); this.idle(); return p.endNow();
    }
    // Asked for in the middle of the showing, it goes on from the same spot, seen the new way.
    if (GOES_ON.includes(c) && step === "demo" && !this.now_.waiting) { p.resume(); return this.show({ state: "speaking" }); }
    if (GOES_ON.includes(c) && on) { if (step === "free") { p.resume(); return this.idle(); } this.carryOn(); }
  }
  private was = false;
  /** What they asked for stays on the screen for a moment, even when the lesson goes straight on. */
  private fresh = 0;
  private news() { return Date.now() >= this.fresh; }
  private skipRest() { if (this.between) { this.between.left = 0; this.called = true; } else { this.called = true; this.needs.body.player!.skipRest(); } }
  /** Another set, straight away. */
  restart() { this.halt(); this.put(); this.tried = []; this.show({ rep: 1, danger: null, calls: [], note: null }); this.go(this.may ? "set" : "free"); }
  leave() { this.halt(); this.ears.mute(); this.show({ state: "leaving" }); }
  left() { if (this.now_.state === "leaving") this.show({ state: "away" }); }
  close() { this.closed = true; for (const a of this.pending) a.abort(); clearTimeout(this.asking); this.halt(); this.ears.close(); this.voice.close(); for (const s of this.stops) s(); this.told.clear(); }
}
