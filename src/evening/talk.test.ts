import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EarEvents } from "@/voice/ears";
import { NoTalk, type AgentEvents } from "./agent";
import { LONGEST, PATIENCE, SETTLE } from "./gate";
import { EveningTalk, type EveningNeeds } from "./talk";
import type { EveningFound } from "./turn";

const RATE = 16_000;
const piece = (seconds = 0.2, loud = 8_000) => { const b = new Uint8Array(RATE * seconds * 2), v = new DataView(b.buffer); for (let i = 0; i < b.length / 2; i++) v.setInt16(i * 2, i % 2 ? loud : -loud, true); return b; };

/** Everything around the talk, played by us. `speaker` holds what reached the loudspeaker, with the time. */
class Stage {
  speaker: { at: number; ms: number }[] = []; until = 0; hushed: number[] = []; voiceClosed = false; earsClosed = false; muted: boolean[] = []; overs = 0; asked: string[] = []; stopped = 0;
  on!: AgentEvents; ear!: EarEvents; heard = 0; found: (words: string) => Promise<EveningFound> = async () => ({ found: "nothing" }); micOk = true; earOk = true; call: () => Promise<void> = async () => {};
  needs: EveningNeeds = {
    voice: () => { const s = this; return { open: () => {}, add: (_, b) => { if (s.voiceClosed) throw new Error("the speaker was closed"); const ms = (b.length / 2 / RATE) * 1000; s.speaker.push({ at: Date.now(), ms }); s.until = Math.max(s.until, Date.now()) + ms; }, stop: () => { s.until = 0; s.hushed.push(Date.now()); }, duck: () => {}, close: () => { s.until = 0; s.voiceClosed = true; }, get busy() { return s.until > Date.now(); }, get level() { return 0.5; } }; }, // eslint-disable-line @typescript-eslint/no-this-alias
    ears: (on) => { this.ear = on; return { open: async () => { if (this.micOk) on.state("on"); return this.micOk; }, listen: async () => this.earOk, mute: () => {}, unmute: () => {}, close: () => { this.earsClosed = true; } }; },
    call: async (on, signal) => { this.on = on; await this.call(); signal.throwIfAborted(); return { hear: () => { this.heard++; }, mute: (m) => { this.muted.push(m); }, stop: () => { this.stopped++; } }; },
    check: (words) => { this.asked.push(words); return this.found(words); }, over: () => { this.overs++; },
  };
  talk = new EveningTalk(this.needs);
  pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
  async begin() { void this.talk.begin(); await this.pass(1); }
  say(seconds = 1, done = true) { for (let t = 0; t < seconds - 1e-9; t += 0.2) this.on.sound(piece(), RATE); if (done) this.on.completed(); }
  /** The person speaks, and both ears hear it. */
  async speak(words: string | null, ms = 800) { this.ear.start(); this.ear.sure(); await this.pass(ms + 550); this.ear.end(new Float32Array(10)); if (words) { await this.pass(100); this.on.words(words); } }
  get step() { return this.talk.shown.step; }
  get ended() { return this.talk.shown.ended; }
  /** Milliseconds of the agent's voice that went out from now on. */
  from(t: number) { return this.speaker.filter((x) => x.at >= t).length; }
}
let s: Stage;
beforeEach(() => { vi.useFakeTimers({ now: 1_800_000_000_000 }); s = new Stage(); });
afterEach(() => { vi.useRealTimers(); });

describe("a whole talk", () => {
  it("greets, listens, checks, and only then lets the answer out", async () => {
    await s.begin(); s.say(1); await s.pass(1); expect(s.speaker).toHaveLength(5); expect(s.step).toBe("speaking");
    await s.pass(1200); expect(s.step).toBe("listening"); await s.speak("I walked for twenty minutes"); const asked = Date.now(); s.say(2);
    expect(s.step).toBe("checking"); expect(s.from(asked)).toBe(0); await s.pass(1500); expect(s.asked).toEqual(["I walked for twenty minutes"]); expect(s.from(asked)).toBe(10); expect(s.step).toBe("speaking"); expect(s.talk.shown.heard).toBe("I walked for twenty minutes");
    await s.pass(2200); await s.speak("two rotis and dal"); s.say(1); await s.pass(1500); expect(s.from(asked)).toBe(15); expect(s.talk.told).toEqual(["I walked for twenty minutes", "two rotis and dal"]);
  });
  it("the microphone and our own ear are ready before an address is asked for", async () => { const order: string[] = []; const ears = s.needs.ears; s.needs.ears = (on) => { const e = ears(on); return { ...e, open: async () => { order.push("open"); return e.open(); }, listen: async () => { order.push("listen"); return e.listen(); } }; }; s.call = async () => { order.push("call"); }; await s.begin(); expect(order).toEqual(["open", "listen", "call"]); });
  it("what the microphone hears goes to the agent, and stops with the talk", async () => { await s.begin(); s.ear.raw!(new Float32Array(2048), 48_000); expect(s.heard).toBe(1); s.talk.end(); s.ear.raw!(new Float32Array(2048), 48_000); expect(s.heard).toBe(1); expect([s.earsClosed, s.voiceClosed, s.stopped, s.overs, s.ended]).toEqual([true, true, 1, 1, "asked"]); });
  it("ends at two minutes, whatever is going on", async () => { await s.begin(); for (let t = 0; t < 130 && s.step !== "ended"; t += 10) { s.say(1); await s.speak(`answer ${t}`); await s.pass(8550); } expect(s.ended).toBe("time"); expect(Date.now() - 1_800_000_000_000).toBeLessThanOrEqual(LONGEST + 10_000); const at = Date.now(); s.say(2); await s.pass(3000); expect(s.from(at)).toBe(0); expect(s.overs).toBe(1); });
  it("counts down in whole seconds", async () => { await s.begin(); await s.pass(200); expect(s.talk.shown.left).toBe(LONGEST / 1000); await s.pass(15_000); expect(s.talk.shown.left).toBe(LONGEST / 1000 - 15); });
});

describe("danger", () => {
  it("in the word lists: silence in the same moment, and our server isn't even asked", async () => {
    await s.begin(); s.say(1); await s.pass(1200); await s.speak("I walked"); s.say(3); await s.pass(1500); const before = s.asked.length; expect(s.step).toBe("speaking");
    s.ear.start(); s.ear.sure(); s.on.words("my chest hurts and I can't breathe"); const at = Date.now(); expect(s.step).toBe("danger"); expect(s.talk.shown.sign).toBe("emergency"); expect(s.until).toBe(0); expect(s.voiceClosed).toBe(true); expect(s.stopped).toBe(1);
    s.say(5); s.on.words("fine"); await s.pass(10_000); expect(s.from(at)).toBe(0); expect(s.asked).toHaveLength(before); expect(s.overs).toBe(1); expect(s.step).toBe("danger");
  });
  it("found by our server: what was held is thrown away", async () => { s.found = async () => ({ found: "danger", sign: "despair" }); await s.begin(); s.say(1); await s.pass(1200); await s.speak("there is a grey fog over all of it"); const at = Date.now(); s.say(3); await s.pass(3000); expect(s.from(at)).toBe(0); expect(s.talk.shown).toMatchObject({ step: "danger", sign: "despair", ended: null }); });
  it("in two halves that only mean it together", async () => { await s.begin(); s.say(1); await s.pass(1200); s.ear.sure(); s.on.words("my chest"); s.on.words("hurts a lot"); await s.pass(1); expect(s.step).toBe("danger"); });
  it("found late, after the talk was ended: it still comes up", async () => { s.found = () => new Promise((ok) => setTimeout(ok, 3000, { found: "danger", sign: "despair" })); await s.begin(); s.say(1); await s.pass(1200); await s.speak("a grey fog"); await s.pass(300); s.talk.end(); expect(s.step).toBe("ended"); await s.pass(3000); expect(s.step).toBe("danger"); });
  it("said just before they press End, when the check has not even left: it is still made", async () => { s.found = async () => ({ found: "danger", sign: "despair" }); await s.begin(); await s.speak("a grey fog"); s.talk.end(); expect(s.asked).toEqual([]); await s.pass(200); expect(s.step).toBe("danger"); });
  it("after they left the page nothing comes any more", async () => { s.found = async () => ({ found: "danger", sign: "despair" }); await s.begin(); await s.speak("a grey fog"); const seen = vi.fn(); s.talk.watch(seen); s.talk.close(); await s.pass(1000); expect(seen).toHaveBeenCalledTimes(1); });
});

describe("when something goes wrong it stays silent", () => {
  it("the check fails", async () => { s.found = async () => { throw new Error("503"); }; await s.begin(); s.say(1); await s.pass(1200); await s.speak("I walked"); const at = Date.now(); s.say(3); await s.pass(2000); expect(s.from(at)).toBe(0); expect(s.ended).toBe("unchecked"); });
  it("the check takes too long", async () => { s.found = () => new Promise(() => {}); await s.begin(); s.say(1); await s.pass(1200); await s.speak("I walked"); const at = Date.now(); s.say(3); await s.pass(PATIENCE - 100); expect(s.ended).toBe(null); await s.pass(300); expect(s.ended).toBe("unchecked"); expect(s.from(at)).toBe(0); });
  it("an answer to something we have no words for", async () => { await s.begin(); s.say(1); await s.pass(1200); await s.speak(null); const at = Date.now(); s.say(2); await s.pass(PATIENCE + 1000); expect(s.from(at)).toBe(0); expect(s.ended).toBe("unheard"); });
  it("nobody says anything", async () => { await s.begin(); s.say(1); await s.pass(22_000); expect(s.ended).toBe("silent"); });
  it("the line is cut, or the microphone is taken away", async () => { await s.begin(); s.on.lost(); expect(s.ended).toBe("lost"); s = new Stage(); await s.begin(); s.ear.state("off"); expect(s.ended).toBe("mic"); });
  it("no microphone, or no ear: no address is asked for, and nothing is counted", async () => { for (const [what, why] of [["micOk", "mic"], ["earOk", "ear"]] as const) { s = new Stage(); s[what] = false; s.call = async () => { throw new Error("asked"); }; await s.begin(); expect(s.ended).toBe(why); expect(s.overs).toBe(0); } });
  it("says why no talk was given out", async () => { for (const why of ["done", "out", "closed", "resting", "failed"] as const) { s = new Stage(); s.call = async () => { throw new NoTalk(why); }; await s.begin(); expect(s.ended).toBe(why); } });
  it("given up while the address is on its way: the line isn't kept", async () => { let go!: () => void; s.call = () => new Promise((ok) => { go = ok; }); await s.begin(); expect(s.step).toBe("starting"); s.talk.end(); go(); await s.pass(1); expect(s.ended).toBe("asked"); expect(s.overs).toBe(1); });
});

describe("the small things", () => {
  it("muted: the agent and our ear hear nothing, and it comes back", async () => { await s.begin(); s.talk.mute(true); expect([s.muted, s.talk.shown.muted]).toEqual([[true], true]); s.talk.mute(false); expect(s.muted).toEqual([true, false]); });
  it("muted in the middle of a word, that word is over", async () => { await s.begin(); s.say(1); await s.pass(1200); s.ear.sure(); s.talk.mute(true); await s.pass(PATIENCE + 500); expect(s.step).toBe("listening"); expect(s.ended).toBe(null); });
  it("silence that the agent's side sends all the time is no answer, and ends nothing", async () => {
    await s.begin(); s.say(1); await s.pass(1000); for (let t = 0; t < 40; t++) { s.on.sound(piece(0.2, 20), RATE); await s.pass(200); } expect(s.ended).toBe(null); expect(s.step).toBe("listening");
    await s.speak("I walked"); for (let t = 0; t < 15; t++) { s.on.sound(piece(0.2, 20), RATE); await s.pass(200); } const at = Date.now(); s.say(1); await s.pass(300); expect(s.from(at)).toBe(5); expect(s.ended).toBe(null);
  });
  it("a short rest between two sentences stays in", async () => { await s.begin(); s.on.sound(piece(), RATE); s.on.sound(piece(0.2, 0), RATE); s.on.sound(piece(), RATE); expect(s.speaker).toHaveLength(3); });
  it("the agent says goodbye: what may be heard is heard to the end, and the last words are still checked", async () => {
    await s.begin(); s.say(1); await s.pass(1200); await s.speak("I feel good"); s.say(1); s.on.over(); expect(s.earsClosed).toBe(true); expect(s.ended).toBe(null); await s.pass(900); expect(s.speaker).toHaveLength(10); expect(s.ended).toBe(null); await s.pass(1500); expect(s.ended).toBe("over"); expect(s.asked).toEqual(["I feel good"]);
    s = new Stage(); s.found = async () => ({ found: "danger", sign: "despair" }); await s.begin(); await s.speak("a grey fog"); s.on.over(); await s.pass(1000); expect(s.step).toBe("danger");
  });
  it("words that come in growing pieces are checked together, and what they said isn't doubled", async () => { await s.begin(); s.say(1); await s.pass(1200); s.ear.sure(); s.on.words("I walked"); s.on.words("I walked for twenty"); s.on.words("I walked for twenty minutes"); await s.pass(SETTLE); expect(s.asked).toEqual(["I walked for twenty minutes"]); expect(s.talk.told).toEqual(["I walked for twenty minutes"]); });
});
