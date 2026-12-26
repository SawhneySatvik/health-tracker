"use client";
import { danger, type Sign } from "@taal/rules";
import type { EarEvents } from "@/voice/ears";
import { NoTalk, type Agent, type AgentEvents } from "./agent";
import { Gate, LONGEST, type Do, type Happened, type Why } from "./gate";
import type { EveningFound } from "./turn";

/** Why the talk is over. `asked`: they ended it. `over`: the agent said goodbye. `mic`: there is no microphone to hear them with, `ear`: we couldn't get ready to listen. */
export type Ended = Why | "asked" | "over" | "lost" | "mic" | "ear" | NoTalk["why"];
export interface EveningShown {
  step: "away" | "starting" | "listening" | "checking" | "speaking" | "ended" | "danger";
  /** Their last words. What the agent says is never shown. */ heard: string;
  muted: boolean; /** Seconds. */ left: number; ended: Ended | null; sign: Sign | null;
}
export interface Speaker { open(): void; add(mime: string, bytes: Uint8Array): void; stop(): void; duck(on: boolean): void; close(): void; readonly busy: boolean; readonly level: number }
export interface Listener { open(): Promise<boolean>; listen(): Promise<boolean>; mute(): void; unmute(): void; close(): void }
export interface EveningNeeds {
  voice(): Speaker; ears(on: EarEvents): Listener;
  call(on: AgentEvents, signal: AbortSignal): Promise<Agent>;
  /** Our server's danger check. Throws when it can't tell. */ check(words: string): Promise<EveningFound>;
  /** Tells our server that the talk is over, so that only the minutes that were begun are counted. */ over(): void;
}
const AWAY: EveningShown = { step: "away", heard: "", muted: false, left: LONGEST / 1000, ended: null, sign: null };
/** The ear is sure that someone stopped only this much later. */
const LATE = 550;
/** Words often come in growing pieces. One check for those that come together. */
const TOGETHER = 150;
/** The agent's side may send silence between its sentences, and after them. A long one isn't talk, and nobody has to give words for it. */
const FAINT = 0.004, BREATH = 600;
const TICK = 100, GOODBYE = 6_000;

const faint = (b: Uint8Array) => { const n = b.length >> 1, v = new DataView(b.buffer, b.byteOffset, n * 2); let sum = 0; for (let i = 0; i < n; i++) sum += (v.getInt16(i * 2, true) / 0x8000) ** 2; return Math.sqrt(sum / Math.max(1, n)) < FAINT; };

/** The evening talk. It joins the agent, the microphone, the speaker and the danger check around the gate, and knows nothing of React or of Sarvam. */
export class EveningTalk {
  private now_ = AWAY; private listeners = new Set<() => void>(); private gate: Gate | null = null; private voice: Speaker | null = null; private ears: Listener | null = null; private agent: Agent | null = null;
  private timer: ReturnType<typeof setInterval> | undefined; private soon: ReturnType<typeof setTimeout> | undefined; private stop = new AbortController(); private began = 0; private called = false; private leaving = 0; private still = Infinity; private loud = 0; private closed = false;
  constructor(private needs: EveningNeeds) {}

  get shown() { return this.now_; }
  watch = (tell: () => void) => { this.listeners.add(tell); return () => void this.listeners.delete(tell); };
  level = () => (this.voice?.busy ? this.voice.level : this.now_.muted ? 0 : this.loud);
  /** All they said, for the draft. Nothing else holds on to it. */
  get told(): string[] { return this.gate?.told ?? []; }
  private show(part: Partial<EveningShown>) {
    if (this.closed || (Object.keys(part) as (keyof EveningShown)[]).every((k) => this.now_[k] === part[k])) return;
    this.now_ = { ...this.now_, ...part }; for (const tell of this.listeners) tell();
  }
  private get on() { return !this.closed && this.now_.step !== "ended" && this.now_.step !== "danger"; }

  /** Must be called from a tap, or phones refuse the sound and the microphone. The microphone and our own ear are ready before an address is asked for: that is where the minutes begin. */
  async begin(): Promise<void> {
    if (this.now_.step !== "away") return;
    this.show({ step: "starting" });
    this.voice = this.needs.voice(); this.voice.open();
    this.ears = this.needs.ears({
      start: () => this.voice?.duck(true), nothing: () => this.voice?.duck(false),
      sure: () => { this.voice?.duck(false); this.happened({ is: "voice", ear: "ours" }); }, end: () => this.happened({ is: "quiet", ear: "ours", at: Date.now() - LATE }),
      level: (l) => { this.loud = l; }, raw: (s, rate) => this.agent?.hear(s, rate), state: (s) => { if (s === "off") this.finish("mic"); },
    });
    if (!(await this.ears.open())) return this.finish("mic");
    if (!(await this.ears.listen())) return this.finish("ear");
    if (!this.on) return;
    this.began = Date.now(); this.gate = new Gate(this.began); this.called = true; this.timer = setInterval(() => this.tick(), TICK);
    try {
      const agent = await this.needs.call({
        sound: (bytes, rate) => this.sound(bytes, rate), completed: () => { this.still = Infinity; this.happened({ is: "completed" }); }, interrupt: () => this.happened({ is: "interrupt" }),
        words: (w) => this.words(w), voice: (on) => this.happened(on ? { is: "voice", ear: "theirs" } : { is: "quiet", ear: "theirs" }), over: () => this.goodbye(), lost: () => this.finish("lost"),
      }, this.stop.signal);
      if (!this.on) return agent.stop();
      this.agent = agent; if (this.now_.muted) agent.mute(true);
      this.look();
    } catch (e) { this.finish(e instanceof NoTalk ? e.why : "failed"); }
  }
  mute(on: boolean) {
    if (!this.on || this.now_.muted === on) return;
    this.agent?.mute(on); if (on) { this.ears?.mute(); this.happened({ is: "quiet", ear: "ours" }); } else this.ears?.unmute();
    this.show({ muted: on });
  }
  end() { this.finish("asked"); }
  /** The page is left. Nothing more is said, heard or shown. */
  close() { this.finish("asked"); this.closed = true; this.listeners.clear(); }

  private sound(bytes: Uint8Array, rate: number) {
    this.still = faint(bytes) ? this.still + (bytes.length / 2 / rate) * 1000 : 0; if (this.still > BREATH) return;
    this.happened({ is: "sound", bytes, rate });
  }
  /** The word lists come first, here on this device, before anything else looks at the words. */
  private words(words: string) {
    if (this.closed || !this.gate) return;
    const sign = danger(words); if (sign) return this.found(0, { found: "danger", sign });
    this.happened({ is: "words", words }); if (this.on) this.show({ heard: words.trim() });
  }
  private async check(id: number, words: string) {
    const found = await this.needs.check(words).catch(() => null);
    if (!this.closed) this.found(id, found);
  }
  private found(id: number, f: EveningFound | null) {
    if (f?.found === "danger") this.now_ = { ...this.now_, sign: f.sign };
    this.happened({ is: "checked", id, found: f?.found ?? "unsure" });
  }

  private happened(e: Happened) { if (!this.closed && this.gate) { for (const d of this.gate.step(e, Date.now())) this.carryOut(d); this.look(); } }
  private carryOut(d: Do) {
    switch (d.do) {
      case "play": if (this.on) this.voice?.add(`audio/pcm;rate=${d.rate}`, d.bytes); return;
      case "hush": this.still = Infinity; this.voice?.stop(); return;
      case "check": {
        const sign = danger(d.words); if (sign) return this.found(d.id, { found: "danger", sign });
        // All words of this answer are in the newest one, so one that is overtaken needn't be asked.
        clearTimeout(this.soon); this.soon = setTimeout(() => void this.check(d.id, d.words), TOGETHER); return;
      }
      case "danger": this.shut(); return this.show({ step: "danger", ended: null });
      case "end": return this.finish(this.leaving && d.why !== "unchecked" ? "over" : d.why);
    }
  }
  private tick() {
    this.happened({ is: "tick" }); if (!this.on) return;
    this.show({ left: Math.max(0, Math.ceil((LONGEST - (Date.now() - this.began)) / 1000)) });
    if (this.leaving && (Date.now() - this.leaving > GOODBYE || (!this.voice?.busy && !this.gate?.waiting))) this.finish("over");
  }
  private look() { if (this.on && this.agent) this.show({ step: this.voice?.busy ? "speaking" : this.gate?.waiting ? "checking" : "listening" }); }
  /** The agent has ended the talk. What may still be heard is heard, and the last words are still checked. */
  private goodbye() { if (!this.on || this.leaving) return; this.leaving = Date.now(); this.ears?.close(); this.happened({ is: "quiet", ear: "ours" }); }
  private finish(ended: Ended) { if (!this.on || this.now_.step === "away") return; this.shut(); this.show({ step: "ended", ended }); }
  /** The line, the microphone and the speaker are closed for good. Checks that are still on their way may yet find danger. */
  private shut() {
    clearInterval(this.timer); this.stop.abort(); this.agent?.stop(); this.agent = null; this.ears?.close(); this.voice?.close();
    if (this.called) { this.called = false; this.needs.over(); }
  }
}
