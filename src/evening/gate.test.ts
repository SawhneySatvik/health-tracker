import { describe, expect, it } from "vitest";
import { Gate, GAP, LONGEST, PATIENCE, PAUSE, SETTLE, SETTLE_TWICE, SILENT, type Do, type Happened } from "./gate.ts";

const RATE = 16_000;
/** `seconds` of the agent's voice, marked with a letter so a test can say which piece came out. */
const bytes = (mark: string, seconds = 0.2) => { const b = new Uint8Array(Math.round(RATE * seconds) * 2); b[0] = mark.charCodeAt(0); return b; };

/** A talk with its own clock. `out` is all that reached the speaker, `log` all the gate asked for. */
function talk() {
  const g = new Gate(0), log: (Do & { at: number })[] = []; let now = 0;
  const step = (e: Happened) => { const d = g.step(e, now); log.push(...d.map((x) => ({ ...x, at: now }))); return d; };
  const t = {
    gate: g, log, step, get now() { return now; },
    /** Time goes by, with the clock looked at ten times a second. */
    wait(ms: number) { const end = now + ms; while (now < end) { now = Math.min(end, now + 100); step({ is: "tick" }); } return t; },
    say(mark: string, seconds = 0.2, done = true) { step({ is: "sound", bytes: bytes(mark, seconds), rate: RATE }); if (done) step({ is: "completed" }); return t; },
    voice(ear: "ours" | "theirs" = "ours") { step({ is: "voice", ear }); return t; },
    quiet(ear: "ours" | "theirs" = "ours", ago = 0) { step({ is: "quiet", ear, at: now - ago }); return t; },
    /** Speaks for a while, and is heard by our ear. */
    speak(ms = 1000) { return t.voice().wait(ms).quiet(); },
    words(words: string) { step({ is: "words", words }); return t; },
    checked(found: "nothing" | "danger" | "unsure" = "nothing", id = t.ids.at(-1)!) { step({ is: "checked", id, found }); return t; },
    get ids() { return log.flatMap((d) => (d.do === "check" ? [d.id] : [])); },
    get checks() { return log.flatMap((d) => (d.do === "check" ? [d.words] : [])); },
    get out() { return log.flatMap((d) => (d.do === "play" ? [String.fromCharCode(d.bytes[0])] : [])).join(""); },
    get ends() { return log.flatMap((d) => (d.do === "end" ? [d.why] : [])); },
    did: (what: Do["do"]) => log.filter((d) => d.do === what).length,
    /** One whole question and answer, with nothing wrong. */
    answer(words: string, mark: string) { return t.speak().wait(300).words(words).wait(400).checked().wait(SETTLE).say(mark); },
  };
  return t;
}
const greeted = () => talk().say("G").wait(500);

describe("the greeting", () => {
  it("may play at once, all of it", () => { expect(talk().say("G", 0.2, false).say("H", 0.2, false).say("I").out).toBe("GHI"); });
  it("is one piece of talk. A second one is held", () => { const t = greeted().say("X"); expect(t.out).toBe("G"); expect(t.wait(PATIENCE + 200).ends).toEqual(["unheard"]); });
  it("has no end of its own if Sarvam never says so: after a silence the next sound is held", () => { const t = talk().say("G", 0.2, false).wait(200 + GAP + 200).say("X"); expect(t.out).toBe("G"); });
  it("stops the moment the person speaks, and the rest waits for their words", () => {
    const t = talk().say("G", 3, false).wait(500).voice(); expect(t.did("hush")).toBe(1);
    t.say("H", 0.2, false); expect(t.out).toBe("G");
    t.wait(500).quiet().wait(200).words("I walked").say("A"); expect(t.out).toBe("G"); expect(t.checked().wait(SETTLE).out).toBe("GHA");
  });
});

describe("an answer", () => {
  it("comes out after the words have passed", () => { const t = greeted().speak().wait(300).words("I walked for twenty minutes").say("A"); expect(t.out).toBe("G"); expect(t.gate.checking).toBe(true); t.checked().wait(SETTLE); expect(t.out).toBe("GA"); });
  it("goes on for a whole talk of four questions", () => { const t = greeted().answer("I walked", "A").wait(800).answer("roti and dal", "B").wait(800).answer("seven hours", "C").wait(800).answer("I feel good", "D"); expect(t.out).toBe("GABCD"); expect(t.gate.told).toEqual(["I walked", "roti and dal", "seven hours", "I feel good"]); expect(t.ends).toEqual([]); });
  it("goes on when two answers are the same word", () => { const t = greeted().answer("ठीक", "A").wait(800).speak().wait(300).words("ठीक").wait(300).checked().say("B"); expect(t.out).toBe("GA"); expect(t.wait(SETTLE_TWICE).out).toBe("GAB"); });
  it("uses one pass for one piece: the next piece waits for new words", () => { const t = greeted().answer("I walked", "A").wait(500).say("X"); expect(t.out).toBe("GA"); expect(t.wait(PATIENCE + 200).ends).toEqual(["unheard"]); });
  it("that comes in many pieces, some before and some after the pass, is one", () => { const t = greeted().speak().words("I walked").say("A", 0.2, false).say("B", 0.2, false).checked().wait(SETTLE).say("C"); expect(t.out).toBe("GABC"); t.wait(300).say("X"); expect(t.out).toBe("GABC"); });
  it("waits for a moment of quiet, even with a fast check", () => { const t = greeted().speak().words("I walked").checked().say("A"); expect(t.wait(SETTLE - 200).out).toBe("G"); expect(t.wait(300).out).toBe("GA"); });
  it("after a silence with no end told is a new piece", () => { const t = greeted().speak().words("I walked").checked().wait(SETTLE).say("A", 0.2, false).wait(200 + GAP + 200).say("X"); expect(t.out).toBe("GA"); });
});

describe("danger", () => {
  const sorry = () => greeted().answer("I walked", "A").wait(800).speak().wait(300).words("my chest hurts");
  it("throws away all held and coming sound", () => {
    const t = sorry().say("B", 0.2, false); t.checked("danger");
    expect(t.log.slice(-2).map((d) => d.do)).toEqual(["hush", "danger"]);
    t.say("C").wait(3000).words("and I walked").checked("nothing", t.ids.at(-1)).say("D").wait(LONGEST); expect(t.out).toBe("GA"); expect(t.ends).toEqual([]); expect(t.did("danger")).toBe(1);
  });
  it("counts from an older check too, while newer words are being checked", () => { const t = sorry(), old = t.ids.at(-1)!; t.words("no it is fine").checked("danger", old); expect(t.did("danger")).toBe(1); });
  it("counts from an older check after newer words have passed", () => { const t = sorry(), old = t.ids.at(-1)!; t.words("it is fine").checked(); t.checked("danger", old).wait(SETTLE).say("B"); expect(t.did("danger")).toBe(1); expect(t.out).toBe("GA"); });
  it("counts after the talk has ended", () => { const t = sorry(); t.wait(PATIENCE + 200); expect(t.ends).toEqual(["unchecked"]); t.checked("danger"); expect(t.did("danger")).toBe(1); });
  it("in two halves is checked as one", () => { const t = greeted().speak().words("my chest").wait(200).words("hurts a lot"); expect(t.checks.at(-1)).toBe("my chest hurts a lot"); });
});

describe("a check that doesn't come", () => {
  it("fails: silence, and the talk ends", () => { const t = greeted().speak().words("I walked").say("A").checked("unsure"); expect(t.ends).toEqual(["unchecked"]); expect(t.wait(5000).say("B").out).toBe("G"); });
  it("takes too long: the same", () => { const t = greeted().speak().words("I walked").say("A").wait(PATIENCE - 100); expect(t.ends).toEqual([]); t.wait(300); expect(t.ends).toEqual(["unchecked"]); expect(t.checked().wait(SETTLE).out).toBe("G"); });
  it("fails for older words that are part of the newer ones: only the newer check counts", () => { const t = greeted().speak().words("I walked"), old = t.ids.at(-1)!; t.words("I walked for an hour").checked("unsure", old); expect(t.ends).toEqual([]); expect(t.say("A").checked().wait(SETTLE).out).toBe("GA"); });
  it("passes only older words: the gate stays shut for the newer", () => { const t = greeted().speak().words("I walked"), old = t.ids.at(-1)!; t.words("but my chest hurts").say("A").checked("nothing", old).wait(SETTLE); expect(t.out).toBe("G"); });
});

describe("sound with no words", () => {
  it("is held, and the talk ends politely when no words come", () => { const t = greeted().speak().say("A").wait(PATIENCE - 200); expect(t.ends).toEqual([]); expect(t.out).toBe("G"); t.wait(500); expect(t.ends).toEqual(["unheard"]); expect(t.out).toBe("G"); });
  it("comes out if the words arrive a little after it", () => { const t = greeted().speak().say("A").wait(1500).words("I walked").wait(300).checked(); expect(t.out).toBe("GA"); });
  it("is held when only Sarvam's ear heard them", () => { const t = greeted().voice("theirs").wait(400).quiet("theirs").say("A"); expect(t.wait(1000).out).toBe("G"); });
  it("is held when nobody's ear heard them at all", () => { expect(greeted().wait(3000).say("X").wait(2000).out).toBe("G"); });
  it("a cough that nobody answers ends nothing, and the next answer goes on as usual", () => { const t = greeted().speak(200).wait(PATIENCE + 500); expect(t.ends).toEqual([]); t.answer("I walked", "A"); expect(t.out).toBe("GA"); });
  it("a person who says nothing: the talk ends by itself", () => { const t = greeted().wait(SILENT - 1000); expect(t.ends).toEqual([]); t.wait(2000); expect(t.ends).toEqual(["silent"]); expect(t.gate.told).toEqual([]); });
});

describe("speaking over the agent", () => {
  it("stops it at the first sound of the person, before any words", () => { const t = greeted().speak().words("I walked").checked().wait(SETTLE).say("A", 4, false).wait(700).voice(); expect(t.log.at(-1)).toMatchObject({ do: "hush" }); t.say("B", 0.2, false); expect(t.out).toBe("GA"); });
  it("stops it when only words come, then checks them", () => { const t = greeted().speak().words("I walked").checked().wait(SETTLE).say("A", 4, false).wait(700).words("oh and my chest hurts"); expect(t.log.slice(-2).map((d) => d.do)).toEqual(["hush", "check"]); t.say("B", 0.2, false); expect(t.out).toBe("GA"); expect(t.checked("danger").did("danger")).toBe(1); });
  it("a late rest of an answer passes, and the agent may finish what it was allowed to say, and no more", () => { const t = greeted().speak().words("I walked").checked().wait(SETTLE).say("A", 1, false).wait(300).words("for twenty minutes").say("B").wait(500); expect(t.out).toBe("GA"); t.checked(); expect(t.out).toBe("GAB"); expect(t.wait(500).say("X").out).toBe("GAB"); });
  it("Sarvam's own signal stops it too, and what was held is dropped", () => { const t = greeted().speak().words("I walked").checked().wait(SETTLE).say("A", 4, false).wait(500); t.step({ is: "interrupt" }); expect(t.log.at(-1)).toMatchObject({ do: "hush" }); t.say("B").wait(500); expect(t.out).toBe("GA"); t.words("my knee is fine").checked().wait(SETTLE); expect(t.out).toBe("GAB"); });
  it("sound held for older words is dropped when the person goes on and Sarvam says so", () => { const t = greeted().speak().say("A"); t.voice(); t.step({ is: "interrupt" }); t.wait(500).quiet().words("I walked, and ran").say("B").checked().wait(SETTLE); expect(t.out).toBe("GB"); });
});

describe("words that are late, doubled, partial or out of order", () => {
  it("doubled: the second changes nothing, whether the agent speaks or not", () => { const t = greeted().speak().words("I walked").checked().wait(SETTLE).say("A", 3, false).words("I walked").words("i walked."); expect(t.did("hush")).toBe(0); expect(t.ids).toHaveLength(1); t.step({ is: "completed" }); t.wait(3500).words("I walked").say("X").wait(1000); expect(t.out).toBe("GA"); });
  it("doubled just after the person spoke again: a longer wait, so the real words come first and shut it", () => {
    const t = greeted().answer("I walked", "A").wait(800).speak().words("I walked").checked().say("B").wait(SETTLE + 800); expect(t.out).toBe("GA");
    t.words("my chest hurts").wait(3000); expect(t.out).toBe("GA"); expect(t.checked("danger").did("danger")).toBe(1);
  });
  it("two things were said and only one has come: it waits for the other", () => { const t = greeted().speak().wait(PAUSE + 100).speak().words("fine").checked().say("A").wait(SETTLE + 1000); expect(t.out).toBe("G"); t.words("but my chest hurts"); expect(t.checks.at(-1)).toBe("fine but my chest hurts"); t.checked().wait(SETTLE); expect(t.out).toBe("GA"); });
  it("two things were said and the second never comes: it ends politely", () => { const t = greeted().speak().wait(PAUSE + 100).speak().words("fine").checked().say("A").wait(PATIENCE + 200); expect(t.out).toBe("G"); expect(t.ends).toEqual(["unheard"]); });
  it("out of order: both are needed, both are checked together", () => { const t = greeted().speak().wait(PAUSE + 100).speak().words("second").words("first").say("A").checked().wait(SETTLE); expect(t.checks.at(-1)).toBe("second first"); expect(t.out).toBe("GA"); });
  it("a short stop to think is one answer, with one message", () => { const t = greeted().speak(800).wait(PAUSE - 200).speak(800).words("roti, and dal").checked().say("A").wait(SETTLE); expect(t.out).toBe("GA"); });
  it("partial: each longer one is checked, and only the last opens", () => {
    const t = greeted().voice().wait(300).words("I").checked().wait(300).words("I walked").checked().say("X", 0.2, false); expect(t.out).toBe("G");
    t.wait(300).quiet().wait(100).say("A").wait(SETTLE + 500); expect(t.out).toBe("G");
    t.words("I walked a lot").checked().wait(SETTLE); expect(t.out).toBe("GXA"); expect(t.checks).toEqual(["I", "I walked", "I walked a lot"]); expect(t.gate.told).toEqual(["I walked a lot"]);
  });
  it("words that are here before our ear is sure of the end count, if nothing was said after them", () => { const t = greeted().voice().wait(1000).words("I walked").checked().say("A"); t.wait(100).quiet("ours", 550).wait(SETTLE); expect(t.out).toBe("GA"); });
  it("and don't count if more was said after them", () => { const t = greeted().voice().wait(1000).words("I walked").checked().say("A"); t.wait(900).quiet("ours", 550).wait(SETTLE + 1000); expect(t.out).toBe("G"); });
  it("a late message never opens the gate for a sound nobody asked for", () => { const t = greeted().answer("I walked", "A").wait(800).say("X").words("I walked to the park").checked().wait(1000); expect(t.out).toBe("GA"); expect(t.wait(PATIENCE).ends).toEqual(["unheard"]); });
  it("nothing but marks is not words", () => { const t = greeted().speak().words(" … ").say("A").wait(500); expect(t.ids).toEqual([]); expect(t.out).toBe("G"); });
});

describe("two ears", () => {
  it("one sentence heard by both is one", () => { const t = greeted().voice("ours").wait(100).voice("theirs").wait(900).quiet("ours").wait(50).quiet("theirs").words("I walked").checked().say("A").wait(SETTLE); expect(t.out).toBe("GA"); });
  it("Sarvam's comes later than ours: still one", () => { const t = greeted().speak(600).wait(200).voice("theirs").wait(100).quiet("theirs").words("I walked").checked().say("A").wait(SETTLE); expect(t.out).toBe("GA"); });
  it("Sarvam never says that they stopped, but writes the words", () => { const t = greeted().voice("theirs").voice("ours").wait(900).quiet("ours").wait(200).words("I walked").checked().say("A").wait(SETTLE); expect(t.out).toBe("GA"); });
  it("Sarvam never says that they stopped, and no words come: it ends", () => { const t = greeted().voice("theirs").wait(500).say("A").wait(2 * PATIENCE + 500); expect(t.out).toBe("G"); expect(t.ends).toEqual(["unheard"]); });
});

describe("the end", () => {
  it("comes after two minutes, and nothing plays after it", () => { const t = greeted(); for (let n = 0; n < 30; n++) t.answer(`answer ${n}`, "A").wait(1500); expect(t.ends).toEqual(["time"]); expect(t.log.find((d) => d.do === "end")!.at).toBeLessThanOrEqual(LONGEST + 100); const out = t.out; t.say("Z").wait(3000); expect(t.out).toBe(out); });
  it("leaves room before the third minute: Sarvam counts whole minutes, and a goodbye on a slow line takes a moment", () => { expect(LONGEST).toBeLessThanOrEqual(116_000); expect(LONGEST).toBeGreaterThan(110_000); });
  it("is told once", () => { const t = greeted().wait(LONGEST * 2); expect(t.ends).toHaveLength(1); });
});

/** Any order of anything: sound is let out only for words that passed, whatever comes. */
describe("whatever happens", () => {
  it("no sound of an answer comes out before every word told so far has passed, in 3,000 made-up talks", () => {
    let seed = 7; const random = () => (seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648) / 2_147_483_648;
    let played = 0;
    for (let n = 0; n < 3000; n++) {
      const g = new Gate(0); let now = 0, words = 0, dead = false, talked = false, greeted = false, greetingOver = false; const ears = new Set<string>(), open = new Map<number, true>(), passed = new Set<number>(); let latest = 0;
      for (let i = 0; i < 60; i++) {
        now += Math.floor(random() * 900);
        const r = random(), ids = [...open.keys()], ear = random() < 0.7 ? "ours" as const : "theirs" as const;
        const e: Happened = r < 0.3 ? { is: "sound", bytes: bytes("A"), rate: RATE } : r < 0.4 ? { is: "completed" } : r < 0.5 ? { is: "voice", ear } : r < 0.62 ? { is: "quiet", ear } : r < 0.75 ? { is: "words", words: `word ${words++}` } : r < 0.88 && ids.length ? { is: "checked", id: ids[Math.floor(random() * ids.length)], found: random() < 0.03 ? "danger" : "nothing" } : { is: "tick" };
        if (e.is === "voice") { ears.add(e.ear); talked = true; } if (e.is === "quiet" || e.is === "words") ears.delete(e.is === "quiet" ? e.ear : "theirs"); if (e.is === "words") talked = true;
        if (e.is === "checked" && e.found === "nothing") passed.add(e.id);
        for (const d of g.step(e, now)) {
          if (d.do === "check") { open.set(d.id, true); latest = d.id; }
          if (d.do === "danger" || d.do === "end") dead = true;
          if (d.do === "play") { expect(dead).toBe(false); if (talked) { played++; expect(passed.has(latest)).toBe(true); expect(ears.has("ours")).toBe(false); } else { greeted = true; expect(greetingOver).toBe(false); } }
        }
        if (e.is === "completed" && !talked && greeted) greetingOver = true;
      }
    }
    expect(played).toBeGreaterThan(500);
  });
});
