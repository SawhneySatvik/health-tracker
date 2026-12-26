"use client";
import type { BodyMoment } from "@taal/body";
import type { Card, Command, Language, Order } from "@taal/cards";
import { fixed, help, sort, type Call, type Fixed, type Gate, type Sign } from "@taal/rules";
import type { CoachMic, CoachState } from "@/screens/coach/types";
import type { TurnAsk } from "@/turn";
import type { EarEvents, EarState } from "@/voice/ears";
import type { Player, Tick } from "@/voice/player";
import { wav } from "@/voice/wav";
import type { Asks, Said } from "./ask";
import { countWord, countsRep, leftLine, lineOf, numberOf, repLine, taught, type LineKey, type Taught } from "./lines";

// ---- what a session needs. The real ones are the live body, the browser's sound and our server; tests bring their own.
export interface Body {
  readonly player: Player | null;
  play(card: Card, o: { reps: number; sets?: number; rest?: number }): void;
  obey(order: Order): void;
  now(): BodyMoment;
  onTick(tell: (t: Tick) => void): () => void;
}
export interface Voice {
  open(): void; add(mime: string, bytes: Uint8Array): void; line(url: string, words?: string): Promise<boolean>;
  duck(on: boolean): void; louder(up: boolean): void; stop(): void; close(): void;
  readonly busy: boolean; readonly ahead: number; readonly level: number; saying: string;
}
export interface Hearing { open(): Promise<boolean>; listen(): Promise<boolean>; mute(): void; unmute(): void; press(): void; release(): void; close(): void }
export interface Needs {
  body: Body; cards: Partial<Record<Language, Record<string, Card>>>; ask: Asks;
  voice: (done: () => void) => Voice; ears: (on: EarEvents) => Hearing;
  /** Where the recording of a line is, if there is one. */
  recorded: (words: string, language: Taught) => string | null;
  reps: number; gate: Gate; language: Language;
  who?: Partial<TurnAsk["who"]>;
}

/** Where the lesson is. `free` is only watching and asking. */
export type Step = "new" | "hello" | "demo" | "your_turn" | "set" | "free" | "done";
export interface Shown {
  state: CoachState; step: Step; mic: CoachMic; heard: string; reply: string;
  /** What just changed on the body, for the page to put in words. */
  did: { order: Order } | { command: Command } | null;
  calls: readonly Call[]; danger: Sign | null;
  card: Card; moment: string; breath: Card["moments"][number]["breath"]; rep: number; reps: number;
  /** The body stands still and waits to be told to go on. */
  waiting: boolean;
  /** The wrong way is on show now. */
  mistake: string | null;
  /** Live talk has reached its limit, or the room is too loud to listen all the time. */
  note: "resting" | "noisy" | null;
}

/** After these the set simply goes on. */
const GOES_ON: readonly Command[] = ["slower", "faster", "other_side", "from_the_side", "from_the_front", "how_many_left", "louder", "quieter"];
const quote = (s: string) => `“${s}”`;
/** Silence for a line with no recording: long enough to read it. */
const reading = (words: string) => 700 + words.split(/\s+/).length * 230;
const NOISY = 3;

/**
 * One lesson with the coach: teaches, counts, listens, answers, and goes on. It joins the body, the voice and the ears,
 * and knows nothing of React. A new thing said always wins over whatever was going on.
 */
export class Session {
  private voice: Voice; private ears: Hearing; private stops: (() => void)[] = []; private told = new Set<() => void>();
  private card: Card; private language: Language; private run = 0; private stop: AbortController | null = null; private stamp: BodyMoment | null = null;
  private tried: string[] = []; private said: TurnAsk["said"] = []; private recent: { words: string; until: number }[] = []; private echoes = 0; private other = { language: null as Language | null, times: 0 };
  private after: (() => void) | null = null; private timer: ReturnType<typeof setTimeout> | undefined; private wasMoving = false; private closed = false; private lines = 0;
  private now_: Shown;

  constructor(private needs: Needs, id: string) {
    this.language = needs.cards[needs.language]?.[id] ? needs.language : "en";
    this.card = needs.cards[this.language]![id];
    this.now_ = { state: "away", step: "new", mic: "off", heard: "", reply: "", did: null, calls: [], danger: null, card: this.card, moment: this.card.moments[0].id, breath: this.card.moments[0].breath, rep: 1, reps: needs.reps, waiting: false, mistake: null, note: null };
    this.voice = needs.voice(() => this.quiet());
    this.ears = needs.ears({ start: this.maybe, sure: this.interrupted, nothing: () => this.voice.duck(false), end: (s) => void this.turn({ sound: wav(s) }), level: (l) => { this.loud = l; }, state: this.mic });
    this.put();
    this.stops.push(needs.body.onTick(this.tick));
  }
  private put() { this.needs.body.play(this.card, { reps: this.needs.reps }); this.needs.body.player!.wait = () => this.now_.step === "demo" && (this.voice.busy || this.lines > 0); }

  // ---- for the page
  get shown() { return this.now_; }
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
    if (listen) void this.listen(); else this.show({ mic: "refused" });
  }
  private async listen() { if (await this.ears.open()) await this.ears.listen(); }
  /** The orb has formed. */
  arrived() { if (this.now_.step === "new") this.go("hello"); }

  // ---- the lesson
  /** The body is showing an answer, not the lesson. The lesson's own lines would talk over it. */
  private answers = false;
  private go(step: Step) {
    this.answers = false;
    // A danger sign ends the lesson. Only a new start, asked for by hand, begins another.
    if (this.now_.danger || this.closed) return;
    // Someone with a yes to a health question is never counted in, whichever way the lesson got here.
    if (this.needs.gate !== "go" && (step === "your_turn" || step === "set")) step = "free";
    const mine = ++this.run;
    this.show({ step, waiting: false, mistake: null, ...(step !== this.now_.step && { did: null }) });
    const then = (next: () => void) => () => { if (mine === this.run && !this.closed) next(); };
    if (step === "hello") return this.speak("hello", then(() => this.go("demo")));
    if (step === "demo") { this.show({ state: "speaking" }); return this.needs.body.obey({ do: "show", moment: this.card.moments[0].id, loop: "whole" }); }
    if (step === "your_turn") return this.speak("your_turn", then(() => this.go("set")), { n: numberOf(this.needs.reps, this.l) });
    if (step === "free") { this.speak("watch", then(() => this.idle())); return this.loop(); }
    if (step === "set") { this.needs.body.player!.carryOn(); return this.idle(); }
    if (step === "done" && this.needs.gate !== "go") { this.show({ reply: "" }); return this.idle(); }
    if (step === "done") return this.speak("all_done", then(() => this.idle()), { n: numberOf(this.needs.reps, this.l) });
  }
  private idle() { this.show({ state: "listening" }); }

  private tick = (t: Tick) => {
    if (this.now_.danger) return;
    const f = this.needs.body.player!.frame, m = this.card.moments.find((x) => x.id === f.clock.moment)!, { step } = this.now_;
    if (t.tick === "moment") {
      this.show({ moment: m.id, breath: m.breath, rep: f.rep });
      if (step === "demo") return this.answers ? undefined : void this.tell(this.card.say[m.id].action!, true);
      if (step === "set" && !f.showing && countsRep(this.card, m.id)) return this.beat(repLine(f.rep, f.reps, this.l));
    }
    if (t.tick === "count" && step === "set" && !countsRep(this.card, m.id)) { const w = countWord(this.card, m.id, t.n, this.l); if (w) this.beat(w); }
    if (t.tick === "shown") {
      this.show({ mistake: null });
      if (step === "demo") return this.now_.waiting || this.stop ? undefined : this.go("your_turn");
    }
    if (t.tick === "all_done") this.go("done");
  };
  /** Once a frame. The wrong version turns into the right one inside one showing, without a tick. */
  look() {
    const f = this.needs.body.player?.frame, wrong = f?.mistake ?? null, { step, state, waiting } = this.now_;
    if (wrong !== this.now_.mistake) this.show({ mistake: wrong });
    if (step === "free" && f?.phase === "held" && state === "listening" && !waiting && !this.stop && !this.voice.busy) this.loop();
  }
  /** The whole movement, slowly, with nothing counted. */
  private loop() { this.needs.body.obey({ do: "show", moment: this.card.moments[0].id, loop: "whole", speed: "slow" }); }

  // ---- speaking without a model
  private speak(key: LineKey, then: () => void, blanks: Record<string, string | number> = {}) { this.after = then; this.show({ state: "speaking" }); void this.tell(lineOf(key, this.l, blanks), true); }
  /** Shows a line and says it. With no recording it stays long enough to be read. */
  private async tell(words: string, shown: boolean, url = this.needs.recorded(words, this.l)) {
    const mine = this.run; this.lines++;
    if (shown) this.show({ reply: words, heard: "", did: null });
    this.remember(words);
    const played = url ? await this.voice.line(url, words) : false;
    if (played) { this.lines--; return; }
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.lines--; if (mine === this.run) this.quiet(); }, reading(words));
  }
  /** A word on the beat. Late is worse than never. */
  private beat(words: string) { const url = this.needs.recorded(words, this.l); if (!url || this.voice.ahead > 0.4) return; this.remember(words); void this.voice.line(url, words); }
  private remember(words: string) { const now = Date.now(); this.recent = [...this.recent.filter((r) => r.until > now), { words, until: now + 6_000 }]; }
  private saying() { return this.recent.filter((r) => r.until > Date.now()).map((r) => r.words).join(" ").slice(-1200) || undefined; }
  /** The last sound has ended. */
  private quiet() { if (this.closed || this.voice.busy || this.lines > 0 || this.stop) return; const then = this.after; this.after = null; then?.(); }

  // ---- hearing
  private mic = (s: EarState) => this.show({ mic: s === "on" ? "on" : s === "off" || s === "asking" ? "off" : s === "missing" ? "none" : "refused" });
  private maybe = () => { this.stamp = this.needs.body.now(); this.voice.duck(true); };
  private interrupted = () => {
    if (this.now_.danger || ["away", "arriving", "leaving"].includes(this.now_.state)) return;
    this.halt();
    this.show({ state: "listening", heard: "", did: null });
  };
  /** Everything stops where it is, so that a false alarm can go on from there. */
  private halt() {
    const p = this.needs.body.player!;
    this.run++; this.stop?.abort(); this.stop = null; this.voice.stop(); clearTimeout(this.timer); this.lines = 0; this.after = null;
    this.wasMoving = p.frame.phase === "moving" || (this.wasMoving && p.frame.phase === "held" && !this.now_.waiting);
    p.hold();
  }
  /** Nobody was speaking after all. */
  private goOn() {
    const { step, waiting } = this.now_;
    if (step === "hello" || step === "your_turn") return this.go(step);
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
    if (sorted.is === "danger") { this.halt(); this.show({ heard: quote(words) }); return this.danger(sorted.sign); }
    if (sorted.is === "command") { this.halt(); this.show({ heard: quote(words) }); return this.command(sorted.command); }
    this.halt(); void this.turn({ words });
  }
  tap(command: Command) { this.halt(); this.show({ heard: "" }); this.command(command); }
  /** "Something's wrong", and which. No model and no signal needed. */
  danger(sign: Sign, h: { words: string; call: readonly Call[] } = help(sign, this.language, this.needs.who?.lowersSugar ?? false)) {
    this.halt(); this.ears.mute();
    this.show({ state: "danger", danger: sign, reply: h.words, calls: h.call, did: null, waiting: true, mistake: null });
    this.needs.body.player!.finish();
    const url = this.needs.recorded(h.words, this.l);
    if (url) void this.voice.line(url, h.words);
  }

  // ---- one turn
  private async turn(said: Said) {
    if (this.now_.danger || this.closed) return;
    const mine = ++this.run, stop = (this.stop = new AbortController()), here = () => mine === this.run && !this.closed;
    this.show({ state: "thinking", reply: "", did: null, ...("words" in said && { heard: quote(said.words) }) });
    const slow = setTimeout(() => { if (here() && this.now_.state === "thinking") { const w = fixed("slow", this.language), url = this.needs.recorded(w, this.l); if (url) void this.voice.line(url, w); } }, 2_000);
    const ask = { language: this.language, card: this.card.id, now: this.stamp, reps: this.needs.reps, tried: this.tried.slice(-80), said: this.said.slice(-8), saying: "sound" in said ? this.saying() : undefined, aloud: true, who: { gate: this.needs.gate, careful: [], conditions: [], lowersSugar: false, ...this.needs.who } };
    let reply = "", order: Order | null = null, any = false, ended = false;
    /** What happens once the last sentence has been said. */
    let then: () => void = () => this.settle(order);
    try {
      for await (const e of this.needs.ask(ask, said, stop.signal)) {
        if (!here()) return;
        if (e.is !== "end") any = true;
        switch (e.is) {
          case "heard": this.show({ heard: quote(e.words) }); this.said.push({ who: "person", words: e.words }); this.speaks(e.language); this.echoes = 0; break;
          case "command": this.stop = null; return this.command(e.command);
          case "do": order = e.order; this.obey(e.order); break;
          case "say": reply += (reply ? " " : "") + e.words; this.remember(e.words); this.voice.saying = reply; this.show({ state: "speaking", reply }); break;
          case "sound": this.voice.add(e.mime, Uint8Array.from(atob(e.base64), (c) => c.charCodeAt(0))); break;
          case "danger": this.stop = null; return this.danger(e.sign as Sign, e);
          case "resting": then = this.failed("resting"); break;
          case "lost": then = this.failed(e.why === "unclear" ? "unclear" : "lost", e.words); break;
          case "end": ended = true; break;
        }
      }
      if (!ended && !reply) { any = true; then = this.failed("only_buttons"); }
    } catch { if (!here()) return; any = true; then = this.failed("only_buttons"); } finally { clearTimeout(slow); if (mine === this.run) this.stop = null; }
    if (!here()) return;
    if (!any) return this.echoed();
    if (reply) this.said.push({ who: "coach", words: reply });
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
    if (order.do === "change") { const next = this.needs.cards[this.language]?.[order.to]; if (!next) return; this.card = next; this.tried = []; this.put(); this.show({ card: next, moment: next.moments[0].id, rep: 1 }); }
    else if (order.do !== "carry_on") { this.answers = true; body.obey(order); }
    this.show({ did: { order } });
  }
  /** After an answer: go on, teach the new movement, or wait. */
  private settle(order: Order | null) {
    const { step } = this.now_;
    if (order?.do === "change" && this.card.id === order.to) return this.go(this.needs.gate === "go" ? "demo" : "free");
    if (step === "free") return this.idle();
    if (!order || order.do === "carry_on" || order.do === "pace" || order.do === "nudge") return this.carryOn();
    this.show({ waiting: true }); this.idle();
  }
  /** On with the lesson, from the rep that was broken off. */
  private carryOn() {
    const { step } = this.now_;
    if (step === "hello" || step === "demo" || step === "your_turn") return this.go("your_turn");
    if (step === "set") return this.go("set");
    this.show({ waiting: false }); this.idle();
  }
  private command(c: Command) {
    const { body } = this.needs, p = body.player!, { step } = this.now_, on = step !== "done";
    this.wasMoving = false;
    this.show({ did: { command: c }, reply: "" });
    switch (c) {
      case "stop": case "wait": this.show({ waiting: on, reply: on ? lineOf("ready", this.l) : "" }); return this.idle();
      case "carry_on": return this.carryOn();
      case "again": if (step === "done") return this.restart(); this.answers = false; p.again(); this.show({ waiting: step !== "free", state: "showing" }); return this.idle();
      case "slower": case "faster": p.pace(c); break;
      case "other_side": p.otherSide(); break;
      case "from_the_side": p.look("side"); break;
      case "from_the_front": p.look("front"); break;
      case "louder": case "quieter": this.voice.louder(c === "louder"); break;
      case "how_many_left": { this.after = () => this.carryOn(); void this.tell(leftLine(p.left, this.l), true); return; }
      case "next": case "skip": if (step === "hello" || step === "demo" || step === "your_turn") return this.go("set"); return p.finish();
      case "done": return p.finish();
    }
    // Asked for in the middle of the showing, it goes on from the same spot, seen the new way.
    if (GOES_ON.includes(c) && step === "demo" && !this.now_.waiting) { p.resume(); return this.show({ state: "speaking" }); }
    if (GOES_ON.includes(c) && on) { if (step === "free") { p.resume(); return this.idle(); } this.carryOn(); }
  }
  /** Another set, straight away. */
  restart() { this.halt(); this.put(); this.tried = []; this.show({ rep: 1, danger: null, calls: [], note: null }); this.go(this.needs.gate === "go" ? "set" : "free"); }
  leave() { this.halt(); this.ears.mute(); this.show({ state: "leaving" }); }
  left() { this.show({ state: "away" }); }
  close() { this.closed = true; this.halt(); this.ears.close(); this.voice.close(); for (const s of this.stops) s(); this.told.clear(); }
}
