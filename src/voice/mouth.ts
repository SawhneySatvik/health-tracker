"use client";
import { edges, pcm } from "./wav.ts";

/** A line that isn't here after this long is only shown. */
const PATIENCE = 3_500;
/** Plays the coach's voice: sentences in order, pieces without gaps, and silence the moment it is asked for. */
export class Mouth {
  private context?: AudioContext; private out?: GainNode; private ear?: AnalyserNode; private playing = new Map<AudioBufferSourceNode, { url: string; end: number }>();
  private at = 0; private left: number[] = []; private turn = 0; private work = Promise.resolve(); private lines = new Map<string, Promise<AudioBuffer | null>>();
  /** What is being said now, so its echo can be told from the person. */
  saying = "";
  constructor(private done: () => void = () => {}) {}

  /** Must be called from a tap. */
  open() {
    if (!this.context) {
      this.context = new AudioContext(); this.out = this.context.createGain(); this.ear = this.context.createAnalyser(); this.ear.fftSize = 512;
      this.out.connect(this.ear).connect(this.context.destination);
    }
    void this.context.resume();
  }
  get busy() { return this.playing.size > 0; }
  /** Seconds of sound still to come. */
  get ahead() { return this.context && this.playing.size ? Math.max(0, this.at - this.context.currentTime) : 0; }
  /** 0 to 1, for the rings of the orb. */
  get level() { if (!this.ear || !this.playing.size) return 0; const d = new Uint8Array(this.ear.fftSize); this.ear.getByteTimeDomainData(d); let sum = 0; for (const v of d) sum += ((v - 128) / 128) ** 2; return Math.min(1, Math.sqrt(sum / d.length) * 4); }

  /** One piece of live voice. Pieces are laid end to end on the audio clock. */
  add(mime: string, bytes: Uint8Array) {
    const mine = this.turn, rate = Number(/rate=(\d+)/.exec(mime)?.[1] ?? 24_000);
    this.work = this.work.then(async () => {
      if (!this.context || mine !== this.turn) return;
      let b: AudioBuffer | null;
      if (/pcm|l16/i.test(mime)) { const p = pcm(bytes, this.left); this.left = p.left; if (!p.samples.length) return; b = this.context.createBuffer(1, p.samples.length, rate); b.copyToChannel(p.samples, 0); }
      else b = await this.context.decodeAudioData(bytes.slice().buffer).catch(() => null);
      if (b && mine === this.turn) this.lay(b);
    }).catch(() => undefined);
  }
  private lay(b: AudioBuffer, url = "") {
    const c = this.context!, s = c.createBufferSource(); s.buffer = b; s.connect(this.out!);
    this.at = Math.max(this.at, c.currentTime + 0.03); s.start(this.at); this.at += b.duration; this.playing.set(s, { url, end: this.at });
    s.onended = () => { this.playing.delete(s); if (!this.playing.size) { this.saying = ""; this.done(); } };
  }

  private here = new Set<string>();
  /**
   * A recorded line. Kept after its first use. Gives false when there is no recording, or when it takes too long: the words are on screen by then.
   * On a beat (`now`) it must be here already.
   */
  async line(url: string, words = "", now = false): Promise<boolean> {
    if (!this.context) return false;
    if (now && !this.here.has(url)) { void this.ready(url); return false; }
    const mine = this.turn, b = await Promise.race([this.ready(url), new Promise<null>((r) => setTimeout(r, PATIENCE, null))]);
    if (!b || mine !== this.turn) return false;
    this.saying = words; this.lay(b, url); return true;
  }
  has(url: string) { return this.here.has(url); }
  ready(url: string): Promise<AudioBuffer | null> {
    if (!this.lines.has(url)) this.lines.set(url, fetch(url).then(async (r) => (r.ok ? await this.context!.decodeAudioData(await r.arrayBuffer()) : null)).then((b) => { if (b) this.here.add(url); else this.lines.delete(url); return b; }).catch(() => { this.lines.delete(url); return null; }));
    return this.lines.get(url)!;
  }

  /** A sound that is on this device already, under a name of its own, without the silence around it. Gives its seconds, or null when it can't be played. */
  async have(url: string, sound: ArrayBuffer): Promise<number | null> {
    const whole = await this.context?.decodeAudioData(sound).catch(() => null); if (!whole || !this.context) return null;
    const samples = whole.getChannelData(0), [from, to] = edges(samples, whole.sampleRate), b = this.context.createBuffer(1, Math.max(1, to - from), whole.sampleRate); b.copyToChannel(samples.slice(from, to), 0);
    this.lines.set(url, Promise.resolve(b)); this.here.add(url); return b.duration;
  }
  /** Silences only the sounds whose name begins like this. What else is being said goes on. */
  hush(like: string) {
    let any = false;
    for (const [s, { url }] of this.playing) if (url.startsWith(like)) { any = true; s.onended = null; try { s.stop(); } catch { /* it had not begun */ } this.playing.delete(s); }
    if (!any) return;
    this.at = Math.max(0, ...[...this.playing.values()].map((x) => x.end)); if (!this.playing.size) { this.saying = ""; this.done(); }
  }

  /** Lower while the person may be starting to speak. */
  duck(on: boolean) { if (this.out && this.context) this.out.gain.setTargetAtTime(on ? 0.18 : this.volume, this.context.currentTime, 0.04); }
  private volume = 1;
  louder(up: boolean) { this.volume = Math.min(1.8, Math.max(0.3, this.volume * (up ? 1.35 : 0.7))); this.duck(false); }
  /** Silence, now. Anything still arriving for the old turn is dropped. */
  stop() { this.turn++; this.left = []; this.saying = ""; for (const s of this.playing.keys()) { s.onended = null; try { s.stop(); } catch { /* it had not begun */ } } this.playing.clear(); this.at = 0; this.duck(false); }
  close() { this.stop(); void this.context?.close(); this.context = undefined; }
}
