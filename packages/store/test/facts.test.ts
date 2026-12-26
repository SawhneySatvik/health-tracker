import { describe, expect, it } from "vitest";
import { Fact, forBrief, forCoach, forget, newId, remember, withoutOldWords, yes, type Remembered, type Turn, type Wish } from "../src/index.ts";
import * as general from "../src/index.ts";
import { mindFacts, mindTurns } from "../src/mind.ts";

const at = "2026-12-26T08:00:00.000Z", now = new Date("2026-12-26T12:00:00Z");
const wish = (o: Partial<Wish> = {}): Wish => ({ realm: "move", kind: "like", fact: "Trains before the children wake", words: "bachchon ke uthne se pehle", ...o });
const tell = (facts: Fact[], w: Partial<Wish>, id = newId()): Remembered => remember(facts, wish(w), { id, at });
const added = (r: Remembered) => { if (r.is !== "new") throw new Error(r.is); expect(r.facts.every((f) => Fact.safeParse(f).success)).toBe(true); return r; };
const states = (facts: Fact[]) => facts.map((f) => f.state);

describe("remembering", () => {
  it("keeps a like at once, and a health fact only after a yes", () => {
    const like = added(tell([], {}));
    expect(like).toMatchObject({ ask: false, fact: { state: "kept" } });
    const pain = added(tell(like.facts, { kind: "pain", fact: "Left knee hurts on stairs" }));
    expect(pain).toMatchObject({ ask: true, fact: { state: "asked" } });
    expect(forCoach(pain.facts, now).always).toEqual([]);
    expect(forCoach(yes(pain.facts, pain.fact.id), now).always.map((f) => f.fact)).toEqual(["Left knee hurts on stairs"]);
    expect(added(tell([], { realm: "health", kind: "habit", fact: "Checks sugar on Sundays" })).ask).toBe(true);
  });
  it("knows what it knows, however it is written", () => {
    const { facts, fact } = added(tell([], { fact: "Likes poha" }));
    expect(tell(facts, { fact: " likes  POHA! " })).toEqual({ is: "known", id: fact.id, ask: false });
    expect(tell(facts, { fact: "Likes poha", kind: "dislike" }).is).toBe("new");
    expect(tell(forget(facts, fact.id), { fact: "Likes poha" }).is).toBe("new");
  });
  it("refuses kinds it has no place for, and slips of the most private sort", () => {
    expect(tell([], { kind: "religion" })).toEqual({ is: "refused", why: "kind" });
    for (const fact of ["Call 98765 43210", "Card 4111-1111-1111-1111", "Mail me at a.b@example.com", "The password is mango", "PIN is 4321"]) expect(tell([], { fact }), fact).toEqual({ is: "refused", why: "private" });
    for (const fact of ["Did 3 sets of 12 at 10 kg", "Knee operation on 2019-03-12", "Walks 10,000 steps"]) expect(tell([], { fact }).is, fact).toBe("new");
    expect(tell([], { fact: "  " })).toEqual({ is: "refused", why: "length" });
  });
});

describe("replacing", () => {
  const old = added(tell([], { kind: "pain", fact: "Left knee hurts" })), kept = yes(old.facts, old.fact.id);
  it("puts the old one to rest only once the new one is kept", () => {
    const next = added(tell(kept, { kind: "pain", fact: "Left knee is better", replaces: old.fact.id }));
    expect(states(next.facts)).toEqual(["kept", "asked"]);
    expect(states(yes(next.facts, next.fact.id))).toEqual(["replaced", "kept"]);
    expect(forCoach(yes(next.facts, next.fact.id), now).always.map((f) => f.fact)).toEqual(["Left knee is better"]);
  });
  it("leaves the old one alone after a no", () => {
    const next = added(tell(kept, { kind: "pain", fact: "Left knee is better", replaces: old.fact.id }));
    const after = forget(next.facts, next.fact.id);
    expect(states(after)).toEqual(["kept", "removed"]);
    expect(after[1]).toMatchObject({ fact: null, words: null });
  });
  it("refuses to replace what isn't there, or is no longer kept", () => {
    expect(tell(kept, { replaces: newId() })).toEqual({ is: "refused", why: "nothing_to_replace" });
    expect(tell(forget(kept, old.fact.id), { replaces: old.fact.id })).toEqual({ is: "refused", why: "nothing_to_replace" });
  });
});

describe("removing", () => {
  it("empties every version, so nothing of it is left to read", () => {
    let facts: Fact[] = [], last: string | null = null;
    for (const fact of ["Hates running one", "Hates running two", "Hates running three"]) { const r = added(tell(facts, { kind: "dislike", fact, words: fact, replaces: last })); facts = r.facts; last = r.fact.id; }
    const other = added(tell(facts, { fact: "Likes tea" }));
    for (const id of facts.map((f) => f.id)) {
      const after = forget(other.facts, id);
      expect(states(after)).toEqual(["removed", "removed", "removed", "kept"]);
      expect(JSON.stringify(after)).not.toContain("running");
    }
  });
});

describe("what the coach is given", () => {
  it("every health fact, then the rest by last use, 12 together, and nothing past its date", () => {
    const fact = (o: Partial<Fact>): Fact => ({ id: newId(), realm: "move", kind: "like", fact: "x", words: null, state: "kept", replaces: null, made_at: at, last_used: null, until: null, ...o });
    const pains = Array.from({ length: 3 }, () => fact({ kind: "pain" })), likes = Array.from({ length: 20 }, (_, i) => fact({ fact: `like ${i}`, last_used: i === 7 ? "2026-12-26T09:00:00Z" : null }));
    const given = forCoach([...likes, ...pains, fact({ fact: "over", until: "2026-12-26T11:00:00Z" }), fact({ state: "asked" }), fact({ state: "replaced" })], now);
    expect(given.always).toHaveLength(3);
    expect(given.worth).toHaveLength(9);
    expect(given.worth[0].fact).toBe("like 7");
    expect(forCoach(Array.from({ length: 15 }, () => fact({ kind: "allergy" })), now)).toMatchObject({ always: { length: 15 }, worth: [] });
  });
});

describe("words", () => {
  const turn = (o: Partial<Turn> = {}): Turn => ({ talk_id: newId(), realm: "move", n: 1, who: "person", words: "hello", made_at: at, ...o });
  it("last 30 days and not a second more", () => {
    const edge = turn({ made_at: "2026-11-26T12:00:00Z" }), inside = turn({ made_at: "2026-11-26T12:00:01Z" });
    expect(withoutOldWords([edge, inside], now)).toEqual([inside]);
    expect(forBrief([edge, inside], now)).toEqual([inside]);
  });
  it("gives the last eight, oldest first", () => {
    const all = Array.from({ length: 12 }, (_, i) => turn({ n: i + 1 }));
    expect(forBrief(all, now).map((t) => t.n)).toEqual([5, 6, 7, 8, 9, 10, 11, 12]);
  });
});

describe("the wall around Mind", () => {
  const SECRET = "MIND_SECRET";
  const facts: Fact[] = (["kept", "asked", "replaced"] as const).flatMap((state) => (["pain", "habit", "medicine"] as const).map((kind) => ({ id: newId(), realm: "mind" as const, kind, fact: `${SECRET} ${kind}`, words: SECRET, state, replaces: null, made_at: at, last_used: at, until: null })));
  const turns: Turn[] = [{ talk_id: newId(), realm: "mind", n: 1, who: "person", words: SECRET, made_at: at }];

  it("nothing from Mind comes out of any general read, not even that it is there", () => {
    expect(forCoach(facts, now)).toEqual({ always: [], worth: [] });
    expect(forBrief(turns, now)).toEqual([]);
    // The same words outside Mind are news, not "known already".
    expect(tell(facts, { realm: "move", kind: "pain", fact: `${SECRET} pain` }).is).toBe("new");
    expect(tell(facts, { realm: "move", replaces: facts[0].id })).toEqual({ is: "refused", why: "nothing_to_replace" });
  });
  it("the main door has no way to Mind, and nothing new gets in unnoticed", () => {
    expect(Object.keys(general).filter((name) => /mind|pick/i.test(name))).toEqual([]);
  });
  it("Mind's own path sees Mind, and only Mind", () => {
    const like = added(tell(facts, {}));
    expect(mindFacts(like.facts, now).always.map((f) => f.kind)).toEqual(["pain", "medicine"]);
    expect(mindFacts(like.facts, now).worth.map((f) => f.kind)).toEqual(["habit"]);
    expect(mindTurns([...turns, { ...turns[0], realm: "move" }], now)).toEqual(turns);
  });
});
