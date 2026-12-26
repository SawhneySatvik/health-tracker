import "server-only";
import type { BodyMoment } from "@taal/body";
import type { Card, Order, Style, View } from "@taal/cards";
import { sort } from "@taal/rules";

export interface Step { order: Order; words: string; tried?: string }
/** Shortest first, then what helps most people: pictures and things outside the body. */
const STYLES: Style[] = ["action", "outside", "picture", "feel", "inside"];

/** What to do when someone is lost and no model can help: the card's own words, never the same way twice. */
export function ladder(card: Card, now: BodyMoment | null, tried: string[], mayChange: (id: string) => boolean): Step {
  const moment = card.moments.find((m) => m.id === now?.moment) ?? card.moments[0];
  const say = card.say[moment.id];
  const style = STYLES.find((s) => say[s] && !tried.includes(`${moment.id}:${s}`));
  if (style) return { order: { do: "explain", moment: moment.id, style }, words: say[style]!, tried: `${moment.id}:${style}` };
  if (!tried.includes(`${moment.id}:shown`)) return { order: { do: "show", moment: moment.id, view: card.views.depth ?? card.views.default, speed: "slow", loop: "moment" }, words: say.action!, tried: `${moment.id}:shown` };
  const easier = card.easier.find((e) => mayChange(e.to));
  if (easier) return { order: { do: "change", to: easier.to, why: easier.why }, words: easier.why };
  return { order: { do: "show", moment: card.moments[0].id, speed: "slow", loop: "whole" }, words: say.action! };
}

/** The card's own words for something the body is doing, when the model moved it and said nothing. */
export function wordsFor(order: Order, card: Card): string {
  const action = (id: string) => card.say[id]?.action ?? card.say[card.moments[0].id].action!;
  switch (order.do) {
    case "show": return card.asks.find((a) => a.show.do === "show" && order.light && a.show.moment === order.moment && a.show.light === order.light)?.say ?? action(order.moment);
    case "explain": return card.say[order.moment]?.[order.style] ?? action(order.moment);
    case "show_mistake": return card.mistakes.find((m) => m.id === order.id)?.fix ?? "";
    case "ask": return card.checks.find((c) => c.id === order.check)?.ask ?? "";
    case "change": return [...card.easier, ...card.harder, ...card.swap].find((c) => c.to === order.to)?.why ?? "";
    case "pace": return card.asks.find((a) => a.show.do === "pace" && a.show.to === order.to)?.say ?? "";
    default: return "";
  }
}

const marks = (s: string) => new Set(s.toLowerCase().split(/[^\p{L}\p{M}\p{N}']+/u).filter((w) => w.length > 2));
/** How much of a card line was said, from 0 to 1. Short lines have to be said whole. */
const share = (line: string, said: Set<string>) => { const all = [...marks(line)], n = all.filter((w) => said.has(w)).length; return n >= 3 ? n / all.length : 0; };

/** What the body should show when the coach only spoke: the line of the card that was said brings its own picture. */
export function showFor(words: string, card: Card): Order | null {
  const said = marks(words), found: { order: Order; how: number }[] = [
    ...card.asks.map((a) => ({ order: a.show, how: share(a.say, said) })),
    ...card.mistakes.map((m) => ({ order: { do: "show_mistake", id: m.id } as Order, how: share(m.fix, said) })),
    ...card.checks.map((c) => ({ order: { do: "ask", check: c.id } as Order, how: share(c.ask, said) })),
    ...card.moments.flatMap((m) => Object.entries(card.say[m.id] ?? {}).map(([style, line]) => ({ order: { do: "explain", moment: m.id, style: style as Style } as Order, how: share(line, said) }))),
  ];
  const best = found.reduce((a, b) => (b.how > a.how ? b : a));
  return best.how >= 0.7 ? best.order : null;
}

/**
 * An answer with a check hung on its end, "Both legs, together. Can you wiggle your toes?": the answer is enough, and the body shows it.
 * When the answer isn't a line of the card, only for a question that was asked: someone who tells of trouble may well be asked to feel something.
 */
export function unpad(order: Record<string, unknown>, words: string, card: Card, asked = ""): { order: Record<string, unknown> | null; words: string } {
  const parts = words.match(/[^.!?।]+[.!?।]+\s*/gu) ?? [];
  if (order.do !== "ask" || parts.length < 2 || !/\?\s*$/.test(words)) return { order, words };
  const rest = parts.slice(0, -1).join("").trim(), own = showFor(rest, card);
  if (own && own.do !== "ask" && own.do !== "hold") return { order: { ...own }, words: rest };
  return /\?\s*$/.test(asked) && !own && !/can.?t see|नहीं (देख|दिख)|பார்க்க முடிய|కనిపించ|చూడలే/iu.test(rest) ? { order: null, words: rest } : { order, words };
}

/** "Hold on, someone is at the door" and "I'm back, let's go on": two halves, and one of them is a command. The body obeys it, whatever the coach made of the rest. */
export function obey(order: Record<string, unknown> | null, asked: string): Record<string, unknown> | null {
  const halves = asked.split(/[,.!।;]+/u).map((x) => x.trim()).filter(Boolean); if (halves.length < 2 || asked.includes("?") || order?.do === "stop_for_safety") return order;
  const is = (half: string, want: string) => { const s = sort(half); return s.is === "command" && s.command === want; };
  if (is(halves[0], "wait") && !order) return { do: "hold" };
  return is(halves.at(-1)!, "carry_on") && order?.do !== "hold" ? { do: "carry_on" } : order;
}

const VIEWS: [View, RegExp][] = [
  ["side", /\b(from|on) the side\b|\bside se\b|साइड से|बगल से/i], ["front", /\bfrom the front\b|\b(saamne|samne) se\b|सामने से/i], ["back", /\bfrom (behind|the back)\b|\b(peeche|piche) se\b|पीछे से/i], ["above", /\bfrom above\b|\bupar se\b|ऊपर से/i],
];
const WRONG = /\b(the )?wrong (way|one)\b|\bgalat\b|ग़लत|गलत/i, SHOWS = /look|show|see|dikh|kais|दिख|कैस|காட்ட|எப்படி|చూపి|ఎలా/i, ASKS_WRONG = /\b(wrong|bad|mistake|incorrect|galat|kharab)\b|ग़लत|गलत|ख़राब|தப்ப|தவற|తప్పు/i;
/**
 * The body does what the words say. People believe what they hear, so the words win: which view, and "now the wrong way".
 * `asked` is what the person said: "what does a bad back look like?" is answered with the wrong way too, never with the right one.
 */
export function agree(order: Record<string, unknown>, words: string, card: Card, asked = ""): Record<string, unknown> {
  if (order.view === "behind") order = { ...order, view: "back" };
  // "Yes, sit tall, same press" beside a change to a wall push-up: the line that was said knows what the body should do. Never over a hold, a question or a stop.
  if (["nudge", "change", "pace", "carry_on"].includes(order.do as string)) { const own = showFor(words, card); if (own && own.do !== order.do) return { ...own }; }
  if (order.do === "show" && WRONG.test(words)) {
    const said = marks(words), here = (m: Card["mistakes"][number]) => Math.max(share(m.looks, said), share(m.fix, said)) + (m.moment === order.moment ? 0.05 : 0);
    const best = card.mistakes.reduce((a, b) => (here(b) > here(a) ? b : a));
    if (here(best) >= 0.4) return { do: "show_mistake", id: best.id };
  }
  if (order.do === "show" && ASKS_WRONG.test(asked) && SHOWS.test(asked)) {
    const long = (s: string) => [...marks(s)].filter((w) => w.length > 3), all = new Set([...long(asked), ...long(words)]), hits = (m: Card["mistakes"][number]) => new Set([...long(m.looks), ...long(m.fix), ...m.id.split("_")].filter((w) => all.has(w))).size;
    const best = card.mistakes.reduce((a, b) => (hits(b) > hits(a) ? b : a));
    if (hits(best)) return { do: "show_mistake", id: best.id };
  }
  const said = VIEWS.filter(([, r]) => r.test(words));
  return order.do === "show" && said.length === 1 ? { ...order, view: said[0][0] } : order;
}
