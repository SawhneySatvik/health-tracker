"use client";
import type { MicVAD } from "@ricky0123/vad-web";
import { resample } from "./wav.ts";

export type EarState = "off" | "asking" | "on" | "refused" | "missing";
export interface EarEvents {
  /** The instant sound that may be speech begins. The body's moment is stamped here. */
  start: () => void;
  /** It lasted: this is a person, not a cough. The coach stops talking. */
  sure: () => void;
  end: (samples: Float32Array) => void;
  /** It was nothing. The coach's voice comes back up. */
  nothing: () => void;
  level: (loud: number) => void;
  /** All that the microphone hears, at its own rate, for a talk that goes on somewhere else. */
  raw?: (samples: Float32Array, rate: number) => void;
  state: (s: EarState) => void;
}
const LONGEST = 25;

/**
 * The microphone. Two ways in: hold to talk, which works at once, and always listening,
 * which waits for the speech finder to load.
 */
export class Ears {
  private stream?: MediaStream; private context?: AudioContext; private tap?: AudioWorkletNode | ScriptProcessorNode; private finder?: MicVAD;
  private held: Float32Array[] | null = null; private closed = false;
  constructor(private on: EarEvents) {}

  /** Must be called from a tap, or phones refuse to start sound. */
  async open(): Promise<boolean> {
    if (this.stream) return true;
    if (!navigator.mediaDevices?.getUserMedia) { this.on.state("missing"); return false; }
    this.on.state("asking");
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (e) { this.on.state((e as DOMException).name === "NotFoundError" ? "missing" : "refused"); return false; }
    if (this.closed) { this.close(); return false; }
    this.context = new AudioContext(); await this.context.resume();
    // Small and old, but it works everywhere with no extra file. The finder below has its own, better way in.
    const node = this.context.createScriptProcessor(2048, 1, 1), quiet = this.context.createGain(); quiet.gain.value = 0;
    node.onaudioprocess = (e) => {
      const s = e.inputBuffer.getChannelData(0); let sum = 0; for (const v of s) sum += v * v;
      this.on.level(Math.min(1, Math.sqrt(sum / s.length) * 7));
      if (this.context) this.on.raw?.(s, this.context.sampleRate); // a last piece can come after closing
      if (this.held && this.held.length * 2048 < LONGEST * this.context!.sampleRate) this.held.push(s.slice());
    };
    this.context.createMediaStreamSource(this.stream).connect(node); node.connect(quiet).connect(this.context.destination); this.tap = node;
    this.stream.getAudioTracks()[0].addEventListener("ended", () => { this.stop(); this.on.state("off"); });
    this.on.state("on"); return true;
  }

  /** Hold to talk: from press to release. */
  press() { if (!this.stream || this.held) return; void this.finder?.pause(); this.held = []; this.on.start(); this.on.sure(); }
  release() {
    if (!this.held) return;
    const parts = this.held, rate = this.context!.sampleRate; this.held = null; void this.finder?.start();
    const all = new Float32Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; }
    if (all.length < rate * 0.25) return this.on.nothing();
    this.on.end(resample(all, rate));
  }

  /** Always listening. Loads about 4 MB once, so it is asked for after the body is on screen. */
  async listen(): Promise<boolean> {
    if (this.finder || !this.stream) return Boolean(this.finder);
    try {
      const { MicVAD } = await import("@ricky0123/vad-web");
      if (this.closed || !this.stream) return false;
      this.finder = await MicVAD.new({
        model: "v5", baseAssetPath: "/vad/", onnxWASMBasePath: "/vad/", startOnLoad: false, processorType: "auto",
        getStream: async () => this.stream!, pauseStream: async () => {}, resumeStream: async () => this.stream!,
        // A spoken "stop" is only 160 to 190 ms of clear speech, and a "haan" less than 100. A clap, a thud and a breath give none.
        positiveSpeechThreshold: 0.5, negativeSpeechThreshold: 0.35, redemptionMs: 550, preSpeechPadMs: 320, minSpeechMs: 96,
        onSpeechStart: () => this.on.start(), onSpeechRealStart: () => this.on.sure(), onVADMisfire: () => this.on.nothing(),
        onSpeechEnd: (s) => { if (!this.held) this.on.end(s.length > LONGEST * 16_000 ? s.slice(0, LONGEST * 16_000) : s); },
      });
      if (this.closed) { await this.finder.destroy(); return false; }
      await this.finder.start(); return true;
    } catch { this.finder = undefined; return false; }
  }
  mute() { void this.finder?.pause(); }
  unmute() { void this.finder?.start(); }
  private stop() { void this.finder?.destroy(); this.finder = undefined; this.tap?.disconnect(); this.tap = undefined; void this.context?.close(); this.context = undefined; this.stream?.getTracks().forEach((t) => t.stop()); this.stream = undefined; this.held = null; }
  close() { this.closed = true; this.stop(); }
}
