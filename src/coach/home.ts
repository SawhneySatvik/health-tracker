"use client";
import type { Command, Language } from "@taal/cards";
import { fixed, help, lowersSugar, sort, type Call, type Sign } from "@taal/rules";
import { atHome, type HomeAsk, type HomeEvent, type LogLine, type Place, type PlanWish } from "@/home-turn";
import type { Fill } from "@/setup-turn";
import type { CoachMic, CoachState } from "@/screens/coach/types";
import type { EarEvents, EarState } from "@/voice/ears";
import { wav } from "@/voice/wav";
import type { HomeAsks, Said } from "./ask";
import { CHECKED, worse, type Hearing, type Voice } from "./session";

/** What was written down: in words, with the ids to take it back by. `check` are the ones that wait for a yes. */
export interface Kept { words: string; ids: string[]; check: string[] }
export interface HomeNeeds {
  ask: HomeAsks; voice: (done: () => void) => Voice; ears: (on: EarEvents) => Hearing; language: Language; realm: HomeAsk["realm"];
  /** Built fresh for each turn: the day changes while someone talks. */
  about(): Omit<HomeAsk, "words" | "language" | "realm" | "said" | "saying" | "aloud" | "only_log" | "now">;
  keep(lines: LogLine[], source: "voice" | "tap"): Promise<Kept>;
  sure(ids: string[]): Promise<void>; undo(ids: string[]): Promise<void>;
  /** Changes the plan, or says why not. `back` takes the change back. */
  change(w: PlanWish): Promise<{ ok: boolean; words: string; back?: () => Promise<void> }>;
  mood(is: "low" | "okay" | "good"): Promise<void>;
  /** Something to know next month too. Nothing about health is kept before `yes`. Null when it is known already, or may not be kept. */
  remember(it: Extract<HomeEvent, { is: "remember" }>): Promise<{ words: string; yes?: () => Promise<string>; back: () => Promise<void> } | null>;
  /** Words nobody could read yet. They are kept on the device and read later. */
  later(words: string): Promise<void>;
  go(place: Place, move?: string): void;
  danger(sign: Sign): void;
  online(): boolean;
  /** What someone in Mind is told when nobody can answer, with no signal or while live talk is resting: which number is there day and night. */
  alone(why: "signal" | "resting"): string;
  /** Setup by talking: what an answer changed, and what is asked next. With this, nothing is kept for later. `over`: that was the last one. */
  setup?: { /** What is being asked now. */ first(): string; take(f: Fill): Promise<{ did: string; back?: () => Promise<void>; next: string; over: boolean }>; /** Read out with the ears closed: a list of illnesses must not come back as an answer. */ alone(question: string): boolean };
  /** Said by the coach itself as the talk begins: a nudge from the buddy, or that it is good to see them. Lines it has recordings of, one after the other. */
  hello?(): Promise<readonly string[]>;
  /** The recording of one of the coach's own lines, if there can be one. */
  recorded(words: string): string | null;
}
export type Choice = { id: string; is: "sure" | "undo" | "remember" | "dont" } | { id: string; is: "answer"; words: string };
export interface HomeShown {
  state: CoachState; mic: CoachMic; heard: string; reply: string; did: string; calls: readonly Call[]; danger: Sign | null;
  choices: readonly Choice[]; /** `resting_kept`: what they said is written down, and read when live talk is back. */ note: "resting" | "resting_kept" | "later" | null;
}
const AWAY: HomeShown = { state: "away", mic: "off", heard: "", reply: "", did: "", calls: [], danger: null, choices: [], note: null };
const quote = (s: string) => `“${s}”`, reading = (words: string) => 900 + words.split(/\s+/).length * 230;

/** Talk outside a workout. It joins the voice, the ears and the device, and knows nothing of React. A new thing said always wins. */
export class HomeTalk {
  private voice: Voice; private ears: Hearing; private told = new Set<() => void>(); private now_ = AWAY;
  private run = 0; private stop: AbortController | null = null; private checked = false; private pending = new Set<AbortController>(); private said: HomeAsk["said"] = []; private recent: { words: string; until: number }[] = [];
  private back: (() => Promise<void>) | null = null; private check: string[] = []; private did: string[] = []; private asks = ""; private asked: { words: string; lines: LogLine[] }[] = []; private leaveFor: (() => void) | null = null; private worth: { yes?: () => Promise<string>; back: () => Promise<void> } | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined; private closed = false; private loud = 0; private language: Language;

  constructor(private needs: HomeNeeds) {
    this.language = needs.language;
    this.voice = needs.voice(() => this.quiet());
    this.ears = needs.ears({ start: () => this.voice.duck(true), sure: this.interrupted, nothing: () => this.voice.duck(false), end: (s) => void this.turn({ sound: wav(s) }), level: (l) => { this.loud = l; }, state: (s: EarState) => this.show({ mic: s === "on" ? "on" : s === "off" || s === "asking" ? "off" : s === "missing" ? "none" : "refused" }) });
  }
  get shown() { return this.now_; }
  watch = (tell: () => void) => { this.told.add(tell); return () => void this.told.delete(tell); };
  level = () => (this.voice.busy ? this.voice.level : this.loud);
  /** Mind and setup write nothing down for later. */
  private get keeps() { return this.needs.realm !== "mind" && !this.needs.setup; }
  private show(part: Partial<HomeShown>) { this.now_ = { ...this.now_, ...part }; for (const tell of this.told) tell(); }

  /** Must be called from a tap, or phones refuse the sound and the microphone. */
  begin(listen: boolean) { this.voice.open(); this.show({ ...AWAY, state: "arriving", mic: this.now_.mic }); if (listen) void this.ears.open().then((ok) => { if (ok) return this.ears.listen(); }); }
  arrived() { if (this.now_.state !== "arriving") return; if (this.needs.setup) this.question(this.needs.setup.first()); else { this.idle(); void this.greet(); } }
  private next: string[] = [];
  /** Whatever the person says or does comes first: then nothing is said here. */
  private async greet() {
    const mine = this.run, words = (await this.needs.hello?.().catch(() => [])) ?? [];
    if (!words.length || this.closed || mine !== this.run || this.now_.state !== "listening" || this.now_.heard) return;
    this.next = [...words]; this.show({ state: "speaking", reply: words.join(" ") }); this.one();
  }
  private one() {
    const words = this.next.shift()!, url = this.needs.recorded(words), mine = this.run;
    this.voice.saying = words; this.recent = [...this.recent.slice(-4), { words, until: Date.now() + 12_000 }];
    void (url ? this.voice.line(url, words) : Promise.resolve(false)).then((played) => { if (!played && mine === this.run && !this.closed) this.timer = setTimeout(() => { if (mine === this.run) this.quiet(); }, reading(words)); });
  }
  toggleMic() { if (this.now_.mic === "on") { this.ears.mute(); this.show({ mic: "off" }); } else void this.ears.open().then(async (ok) => { if (ok) { this.show({ mic: "on" }); this.ears.unmute(); await this.ears.listen(); } }); }
  leave() { if (this.worth?.yes) void this.worth.back(); this.worth = null; this.halt(); this.ears.mute(); this.show({ state: "leaving" }); }
  left() { if (this.now_.state !== "leaving") return; this.show({ state: "away" }); const go = this.leaveFor; this.leaveFor = null; go?.(); }
  close() { if (this.worth?.yes) void this.worth.back(); this.worth = null; this.closed = true; for (const a of this.pending) a.abort(); this.halt(); this.ears.close(); this.voice.close(); this.told.clear(); }

  /** Typed. Danger and commands are found on this device, so they work with no signal. */
  type(words: string) {
    const sorted = sort(words, this.language);
    if (sorted.is === "danger") { this.show({ heard: quote(words) }); return this.danger(sorted.sign, this.helpFor(sorted.sign, words)); }
    if (this.now_.danger) return void this.turn({ words });
    if (this.needs.setup && sorted.is === "command" && (sorted.command === "skip" || sorted.command === "next")) { this.show({ heard: quote(words) }); return this.give({ skip: true }); }
    const does = sorted.is === "command" ? atHome(sorted.command, this.needs.realm) : null;
    if (sorted.is === "command" && does && !(this.needs.setup && does === "start")) { this.halt(); this.show({ heard: quote(words), reply: "", did: "", choices: [] }); if (does === "voice") return this.command(sorted.command); this.leave(); this.leaveFor = () => this.needs.go("workout"); return; }
    void this.turn({ words });
  }
  choose(id: string) {
    const c = this.now_.choices.find((x) => x.id === id);
    if (!c || this.now_.danger) return;
    this.halt();
    if (c.is === "sure") { const ids = this.check; this.check = []; this.show({ choices: this.now_.choices.filter((x) => x.is !== "sure"), reply: "", state: "listening" }); return void this.needs.sure(ids); }
    if (c.is === "undo") { const back = this.back; this.back = null; this.check = []; this.did = []; this.asks = ""; this.show({ choices: [], did: "", reply: "", state: "listening" }); return void back?.().then(() => { if (this.needs.setup && !this.closed && this.now_.state === "listening") this.question(this.needs.setup.first()); }); }
    if (c.is === "remember" || c.is === "dont") {
      const w = this.worth, mine = this.run; this.worth = null; this.asks = ""; this.show({ choices: this.now_.choices.filter((x) => x.is !== "remember" && x.is !== "dont"), reply: "", state: "listening" }); this.tell();
      return void (c.is === "dont" ? w?.back() : w?.yes?.().then((did) => { if (this.closed || mine !== this.run) return; this.asks = did; this.tell(); }));
    }
    const a = this.asked[Number(id.slice(7))]; this.asked = [];
    if (a) { this.show({ choices: [], reply: "", heard: quote(a.words) }); void this.keep(a.lines, "tap").then(() => this.idle()); }
  }
  /** An answer to a setup question that was tapped. */
  give(f: Fill) { if (!this.needs.setup || this.now_.danger) return; this.halt(); this.back = null; this.did = []; this.show({ heard: "" }); const mine = this.run; void this.filled(f, () => mine === this.run && !this.closed); }
  private async filled(f: Fill, here: () => boolean) {
    // What was written down last is wrong: it goes, and the same thing is asked again.
    if (f.wrong && this.undoLast) { const back = this.undoLast; this.undoLast = null; await back(); }
    const r = await this.needs.setup!.take(f); if (r.back) this.undoLast = r.back; if (!here()) return;
    this.show({ did: "", choices: [] }); if (r.did) this.done(r.did, r.back);
    if (r.over) this.leaveFor = () => this.needs.go("week");
    this.question(r.next);
  }
  private undoLast: (() => Promise<void>) | null = null;
  /** The coach asks one of its own questions, aloud and on the screen. */
  private question(words: string) {
    const url = this.needs.recorded(words), mine = ++this.run, { mic } = this.now_, deaf = mic === "on" && this.needs.setup!.alone(words);
    this.checked = false; this.show({ state: "speaking", reply: words, note: null }); this.voice.saying = words; this.recent = [...this.recent.slice(-4), { words, until: Date.now() + 12_000 }];
    if (deaf) { this.ears.mute(); this.deaf = true; }
    void (url ? this.voice.line(url, words) : Promise.resolve(false)).then((played) => { if (!played && mine === this.run && !this.closed) this.timer = setTimeout(() => { if (mine === this.run) this.quiet(); }, reading(words)); });
  }
  private deaf = false;
  private helpFor(sign: Sign, words = "") { const a = this.needs.about(); return help(sign, this.language, a.lowers_sugar || lowersSugar(a.medicines), words); }
  /** No model and no signal needed. The help stays on the screen until the person closes it, or something worse comes. */
  danger(sign: Sign, h: { words: string; call: readonly Call[] } = this.helpFor(sign)) {
    if (this.closed || !worse(sign, this.now_.danger)) return;
    this.halt(); this.ears.mute(); this.needs.danger(sign);
    this.show({ state: "danger", ...(this.now_.mic === "on" && { mic: "off" as const }), danger: sign, reply: h.words, calls: h.call, did: "", choices: [] });
    // Said in a language we have no recording for: they read it in theirs, and hear it in the screen's.
    const own = this.needs.recorded(h.words), aloud = own ? h.words : this.helpFor(sign).words, url = own ?? this.needs.recorded(aloud); if (url) void this.voice.line(url, aloud);
  }

  private idle() { this.hearAgain(); this.show({ state: "listening" }); }
  private hearAgain() { if (!this.deaf) return; this.deaf = false; if (this.now_.mic === "on" && !this.now_.danger) { this.ears.unmute(); void this.ears.listen(); } }
  private interrupted = () => { if (this.now_.danger) return this.voice.duck(false); if (["away", "arriving", "leaving"].includes(this.now_.state)) return; this.halt(); this.show({ state: "listening", heard: "" }); };
  /** An answer nobody waits for any more is dropped, but never before its danger check is over. */
  private halt() { this.run++; if (this.checked) this.stop?.abort(); this.stop = null; this.voice.stop(); clearTimeout(this.timer); this.leaveFor = null; this.next = []; }
  /** The last sound has ended. */
  private quiet() { if (this.closed || this.stop || this.now_.state !== "speaking") return; if (this.next.length) return this.one(); if (this.leaveFor) { const go = this.leaveFor; this.leave(); this.leaveFor = go; } else this.idle(); }
  private command(c: Command) { if (c === "louder" || c === "quieter") this.voice.louder(c === "louder"); this.idle(); }
  /** Everything done since they last spoke is shown together, and one tap takes all of it back, the last thing first. */
  private done(words: string, back?: () => Promise<void>) {
    const had = this.back; if (back) this.back = had ? async () => { await back(); await had(); } : back;
    this.did.push(words); this.tell();
  }
  private tell() {
    const more = this.now_.choices.filter((c) => c.is === "answer" || c.is === "remember" || c.is === "dont");
    this.show({ did: [...this.did, this.asks].filter(Boolean).join(". "), choices: [...more.filter((c) => c.is === "answer"), ...(this.check.length ? [{ id: "sure", is: "sure" as const }] : []), ...(this.back ? [{ id: "undo", is: "undo" as const }] : []), ...more.filter((c) => c.is !== "answer")] });
  }
  private async keep(lines: LogLine[], source: "voice" | "tap") {
    const k = await this.needs.keep(lines, source).catch(() => null);
    if (!k || !k.ids.length || this.closed || this.now_.danger) return;
    this.check = [...this.check, ...k.check]; this.done(k.words, () => this.needs.undo(k.ids));
  }

  /** On a danger screen people are still heard, but only for another sign: `only`. */
  private async turn(said: Said) {
    if (this.closed) return;
    const only = this.now_.danger !== null; if (!only) this.halt();
    const mine = only ? -1 : ++this.run, stop = new AbortController(), here = () => mine === this.run && !this.closed, words = "words" in said ? said.words : null, n = this.needs;
    if (only) { if (!n.online()) return; } else {
      this.stop = stop; this.checked = false;
      // A question about remembering that got no answer is a no.
      if (this.worth?.yes) void this.worth.back(); this.worth = null;
      this.back = null; this.asked = []; this.check = []; this.did = []; this.asks = "";
      this.show({ state: "thinking", reply: "", did: "", choices: [], note: null, ...(words && { heard: quote(words) }) });
    }
    if (words && !n.online()) { if (this.keeps) await n.later(words); if (here()) { this.stop = null; this.show({ note: !this.keeps ? null : "later", ...(!this.keeps && { reply: n.alone("signal") }) }); this.idle(); } return; }
    let reply = "", heard = words ?? "", refused = false, spoken = false, ended = false, settled = false;
    this.pending.add(stop);
    const alone = () => { reply = n.alone("resting"); this.show({ state: "speaking", reply }); };
    const lost = async (e: Extract<HomeEvent, { is: "lost" }>) => {
      // In Mind nobody is left with only "say it again": the number that always answers is there.
      if (!this.keeps && e.why === "down") { if (here()) alone(); }
      else if (e.keep && heard && this.keeps) { await n.later(heard); if (here()) this.show({ note: "later" }); }
      else if (here()) { reply = e.words; this.show({ state: "speaking", reply }); const url = n.recorded(e.words); if (url) void this.voice.line(url, e.words); }
    };
    try {
      const recent = this.recent.filter((r) => r.until > Date.now()).map((r) => r.words).join(" ").slice(-1200);
      const ask = { ...n.about(), language: this.language, realm: n.realm, now: new Date().toISOString(), only_log: false, aloud: true, said: this.said.slice(-8), ...("sound" in said && recent && { saying: recent }) };
      for await (const e of n.ask(ask, said, stop.signal)) {
        if (this.closed) throw new Error("left");
        // They have spoken again, or closed the talk. The answer is dropped, but not a sign of danger in what they said before, and not what they told us of their day.
        if (!here() && e.is !== "danger") {
          if (e.is === "heard") heard = e.words;
          if (!CHECKED.has(e.is)) continue;
          settled = true;
          if (!only && n.setup && e.is === "fill") await n.setup.take(e.fill);
          if (!only && this.keeps) { if (e.is === "lines") await this.keep(e.lines, words ? "tap" : "voice"); else if (heard && (e.is === "resting" || (e.is === "lost" && e.keep))) await n.later(heard); }
          stop.abort(); return;
        }
        if (here() && CHECKED.has(e.is)) { this.checked = true; settled = true; }
        switch (e.is) {
          case "heard": heard = e.words; this.language = e.language; this.show({ heard: quote(e.words) }); break;
          case "danger": settled = true; if (here()) this.stop = null; return this.danger(e.sign as Sign, e);
          case "command": this.stop = null; return this.command(e.command);
          case "lines":
            await this.keep(e.lines, words ? "tap" : "voice"); if (!here()) return;
            if (e.ask) { this.asked = e.ask.choices; this.show({ ...(reply ? {} : { reply: e.ask.words }), choices: [...e.ask.choices.map((c, i) => ({ id: `answer:${i}`, is: "answer" as const, words: c.words })), ...this.now_.choices] }); }
            break;
          case "plan": {
            const r = await n.change(e.wish); if (!here()) return;
            if (r.ok) this.done(r.words, r.back);
            // The rules said no, so the model's "sure" is never heard.
            else { refused = true; reply = r.words; this.show({ state: "speaking", reply }); }
            break;
          }
          case "open": { const { place, move } = e; this.leaveFor = () => n.go(place, move); break; }
          case "mood": await n.mood(e.mood); break;
          case "remember": {
            const r = await n.remember(e); if (!here()) { if (r?.yes) void r.back(); return; }
            if (r) { this.worth = r; this.asks = r.words; this.show({ choices: [...this.now_.choices, ...(r.yes ? [{ id: "remember", is: "remember" as const }] : []), { id: "dont", is: "dont" }] }); this.tell(); }
            break;
          }
          case "fill": this.stop = null; if (n.setup) await this.filled(e.fill, here); return;
          case "say": if (refused) break; reply += (reply ? " " : "") + e.words; this.recent = [...this.recent.slice(-4), { words: e.words, until: Date.now() + 8_000 }]; this.voice.saying = reply; this.show({ state: "speaking", reply }); break;
          case "sound": if (refused) break; spoken = true; this.voice.add(e.mime, Uint8Array.from(atob(e.base64), (c) => c.charCodeAt(0))); break;
          case "resting":
            if (!this.keeps) { alone(); break; }
            if (heard) await n.later(heard);
            if (here()) this.show({ note: heard ? "resting_kept" : "resting" });
            break;
          case "lost": await lost(e); break;
          case "end": ended = true; break;
        }
      }
      if (!ended && here() && !reply) await lost({ is: "lost", why: "down", words: fixed("lost", this.language), keep: Boolean(heard) });
    } catch {
      // Typed, and the page was left before anyone had read it.
      if (!here()) { if (!settled && !only && heard && this.keeps) await n.later(heard); return; }
      await lost({ is: "lost", why: "down", words: fixed("lost", this.language), keep: Boolean(heard) });
    } finally { this.pending.delete(stop); }
    if (!here()) return;
    this.stop = null;
    // Nothing from Mind is carried on after the talk has closed, and nothing of it is ever written down.
    if (heard) this.said = [...this.said, { who: "person" as const, words: heard.slice(0, 600) }, ...(reply ? [{ who: "coach" as const, words: reply.slice(0, 600) }] : [])].slice(-8);
    if (!reply && !this.leaveFor) return this.idle();
    if (!this.voice.busy) this.timer = setTimeout(() => { if (here()) { if (this.now_.state === "thinking") this.show({ state: "speaking" }); this.quiet(); } }, spoken ? 250 : reply ? reading(reply) : 300);
  }
}
