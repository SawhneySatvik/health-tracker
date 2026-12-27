// What a line in a new language has to pass, as far as code alone can tell. scripts/languages.ts adds the models.
export type New = "bn" | "mr" | "te" | "ta" | "gu" | "kn" | "od" | "ml" | "pa";
/** screen: only read. coach: said aloud, recorded once. teach: said in a movement, where a wrong word can hurt someone. */
export type Kind = "screen" | "coach" | "teach";
export interface Source { en: string; hi: string; kind: Kind }

const SCRIPT: Record<New, string> = { bn: "Bengali", mr: "Devanagari", te: "Telugu", ta: "Tamil", gu: "Gujarati", kn: "Kannada", od: "Oriya", ml: "Malayalam", pa: "Gurmukhi" };
const ZEROS = [0x966, 0x9e6, 0xa66, 0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66];
/** The app writes 0 to 9 everywhere. */
export const digits = (s: string) => s.replace(/\p{Nd}/gu, (c) => { const at = c.codePointAt(0)!, zero = ZEROS.find((z) => at >= z && at < z + 10); return zero ? String(at - zero) : c; });
/** As it came, with the marks we never use taken out. */
export const tidy = (s: string) => digits(s.normalize("NFC")).replace(/\s*[\u2013\u2014]\s*/g, ", ").replace(/[\u200b\ufeff]/g, "").replace(/\s+/g, " ").trim();

const names = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();
const latin = (s: string) => (s.replace(/\{\w+\}/g, " ").match(/[A-Za-z][A-Za-z.&'’-]*/g) ?? []).map((w) => w.toLowerCase().replace(/[.'’-]+$/, ""));
const numerals = (s: string) => (digits(s).replace(/\{\w+\}/g, " ").match(/\d+(?:[.,:/]\d+)*/g) ?? []).sort().join(" ");
/** How much of it is in the language's own letters. English that the Hindi keeps too, such as Sarvam or PDF, doesn't count. */
export function share(line: string, l: New, hi: string): number {
  const kept = new Set(latin(hi)), rest = line.replace(/\{\w+\}/g, " ").replace(/[A-Za-z][A-Za-z.&'’-]*/g, (w) => (kept.has(w.toLowerCase().replace(/[.'’-]+$/, "")) ? " " : w));
  const all = [...rest].filter((c) => /\p{L}/u.test(c)), own = new RegExp(`\\p{Script=${SCRIPT[l]}}`, "u");
  return all.length ? all.filter((c) => own.test(c)).length / all.length : 1;
}
/** Marathi and Hindi share their letters, so a line left in Hindi has to be told by its words. */
const HINDI = /(^|[\s,।.?!“"(])(है|हैं|हूँ|और|में|नहीं|से|को|के|आप|आपके|आपका|आपकी|यह|वह|ये|कीजिए|लीजिए|दीजिए|रखिए|\p{L}[\p{L}\p{M}]*[िइ]ए)(?=$|[\s,।.?!”")])/gu;
/** Letters, endings and words that Hindi has and Marathi doesn't. One is enough. */
const ONLY_HINDI = /[\u0901\u0958-\u095e]|[\u0915-\u0917\u091c\u0921\u0922\u092b]\u093c|(?<=\p{L}\p{M}*)[\u0947\u094b]\u0902(?![\p{L}\p{M}])|(?<![\p{L}\p{M}])(?:पिंडल\p{L}*[\p{L}\p{M}]*|जांघ[\p{L}\p{M}]*|है|हैं|और|में|नहीं|से|को|के|आप|आपका|आपकी|आपके|यह|वह|वाला|वाली|वाले|हाथ|पेट|नींद|सब|अच्छा|अच्छी|गिलास|कटोरा|कटोरी|पैकेट|बोतल|दीवार|दो|मिनट|वज़न|वजन की|दर्द|अपना|अपनी|अपने|घुटना|घुटने|कंधा|कंधे|नीचे|ऊपर|पीछे|आगे|धीरे|सीधा|सीधी|सीधे|सांस|चावल|दाल|प्याज|टमाटर|इमली|मीठा|बैंगन|करेला|अमरूद|अंगूर|अनार|तरबूज|अनानास|शरीफा|आम|पपीता|शकरकंद|उबला|भुट्टा|अखरोट|किशमिश|भुना|शहद|झींगा|हल्दी|गन्ने|मूंगफली|उन्नीस|मक्की|सरसों|शुरू|कूल्हा|कूल्हे|कूल्हों|जांघ|पिंडली|कद्दू|सलाद)(?![\p{L}\p{M}])/u;

/** Only the consonants, the near ones as one, in any script: "this device" and "\u0c26\u0c3f\u0c38\u0c4d \u0c21\u0c3f\u0c35\u0c48\u0c38\u0c4d" are both "ts tvs". The Indian scripts share one order of letters. */
const bones = (s: string) => [...s.replace(/\{\w+\}/g, " ").toLowerCase().replace(/th/g, "t").replace(/[ps]h/g, (x) => x[0]).replace(/ck|q/g, "k").replace(/gh|wh/g, (x) => (x === "wh" ? "v" : "")).replace(/c(?=[eiy])/g, "s").replace(/c(?!h)/g, "k").replace(/ch|j/g, "c").replace(/x/g, "ks").replace(/w/g, "v").replace(/z/g, "s").replace(/[bf]/g, "p").replace(/d/g, "t").replace(/g/g, "k")].map((c) => {
  const at = c.codePointAt(0)!; if (at < 0x900 || at > 0xd7f) return /[kctpnmyrlvsh ]/.test(c) ? c : "";
  const k = (at - 0x900) % 0x80; return k <= 3 && k ? "n" : k < 0x15 ? "" : k <= 0x18 ? "k" : k === 0x19 ? "n" : k <= 0x1d ? "c" : k === 0x1e ? "n" : k <= 0x22 ? "t" : k === 0x23 ? "n" : k <= 0x27 ? "t" : k <= 0x29 ? "n" : k <= 0x2d ? "p" : k === 0x2e ? "m" : k === 0x2f ? "y" : k <= 0x31 ? "r" : k <= 0x34 ? "l" : k === 0x35 ? "v" : k <= 0x38 ? "s" : k === 0x39 ? "h" : "";
}).join("").replace(/(\w)\1+/g, "$1").replace(/\s+/g, " ").trim();
/** How much a line sounds like the English it came from. A line that only spells the English in other letters isn't a translation. */
/** Words nobody borrows. "High blood pressure" is said in English; "keep it on this device" is not. */
const SMALL = /\b(a|an|the|of|in|on|out|up|to|for|with|is|are|was|has|it|this|that|you|your|me|my|i|we|not|no|and|or)\b/i;
export const spelled = (line: string, en: string) => { const n = en.split(/\s+/).length; return n > 2 && SMALL.test(en) && same(bones(line), bones(en)) > (n > 3 ? 0.65 : 0.7); };

/** Step 1. What is wrong with its letters, numbers or blanks, or null. */
/** A short line that came back as the same sounds and not as an English word was not understood: "bolumu" for a bowl. */
export const nonsense = (line: string, en: string, back: string) => en.split(/\s+/).length < 3 && !/\{/.test(en) && !en.toLowerCase().includes(back.toLowerCase().replace(/[s.]+$/, "").trim()) && bones(back).length > 1 && same(bones(line), bones(back)) > 0.85 && same(bones(line), bones(en)) < 0.85 && same(bones(back), bones(en)) < 0.85 ? "That isn't a word people know. Use the usual one." : null;
export function letters(line: string, s: Source, l: New): string | null {
  if (!line) return "It is empty.";
  const own = share(line, l, s.hi);
  if (own < 0.95) return `Only ${Math.round(own * 100)}% of it is in the right letters.`;
  if (names(line) !== names(s.en) || /[{}]/.test(line.replace(/\{\w+\}/g, ""))) return "The names in curly brackets have to stay exactly as they are.";
  // "three" may become 3, but no digit may come or go.
  const count = amounts(s.en), mine = numerals(line).split(" ").filter(Boolean);
  if (numerals(line) !== numerals(s.en) && numerals(line) !== numerals(s.hi) && !(!numerals(s.en) && mine.every((n) => count.has(Number(n))))) return `The numbers written in digits have to be the same: ${numerals(s.en) || "none"}.`;
  if (spelled(line, s.en)) return "This is the English, only written in other letters.";
  // In all nine, "A instead of B" says B first.
  const swap = s.en.match(/(\{\w+\}) instead of (\{\w+\})/); if (swap && line.indexOf(swap[2]) > line.indexOf(swap[1])) return `${swap[1]} is the new one and ${swap[2]} the old one; here they have changed places.`;
  const part = s.en.match(/(\{\w+\}|\b\d+) of (\{\w+\}|\d+\b)/); if (part && !line.includes("/") && line.indexOf(part[1]) < line.indexOf(part[2])) return `Here ${part[2]} is how many there are in all, so it has to come first.`;
  if (l === "mr") { if (ONLY_HINDI.test(line)) return "There is Hindi in this. Say it in Marathi."; const bare = (x: string) => x.replace(/[\s\p{P}]+/gu, ""); const hindi = line.match(HINDI) ?? []; if (hindi.length > 1 || (bare(line).length > 14 && (bare(line) === bare(s.hi) || same(line, s.hi) > 0.9))) return "This is Hindi, not Marathi."; }
  if (s.kind === "screen" && s.en.length <= 24 && [...line].length > Math.max(s.en.length, [...s.hi].length) * 1.7 + 5) return "Too long for a button. Use the shortest usual word.";
  return null;
}

const NUMBER: Record<string, number> = { two: 2, both: 2, twice: 2, pair: 2, three: 3, thrice: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100 };
const joined = (s: string) => s.toLowerCase().replace(/\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[ -](one|two|three|four|five|six|seven|eight|nine)\b/g, (_, t: string, u: string) => String(NUMBER[t] + (NUMBER[u] ?? 1)));
const amounts = (s: string) => new Set([...(joined(s).match(/[a-z]+/g) ?? []).flatMap((w) => (Object.hasOwn(NUMBER, w) ? [NUMBER[w]] : [])), ...(joined(s).replace(/\{\w+\}/g, " ").match(/\d+/g) ?? []).map(Number)].filter((n) => n > 1));
const NOT = /\b(not|never|no|none|nothing|nobody|without|cannot|neither|nor|avoid|un(?:able|usual)|instead|less|only|free|leave out|off|too|(?:stay|keep) away|refrain|prevent\w*)\b|n['’]t\b/i;
const FIRM = /\b(not|never|cannot|avoid)\b|n['’]t\b/i;
/** Words that point one way, and the words that point the other. A line may not trade one for the other. */
const PAIRS: [RegExp, RegExp, string][] = [
  [/\b(up|upwards?|lift\w*|rais\w*|rise|rising|higher|tall)\b/i, /\b(down|downwards?|low|lower(?:ing|s)?|drop\w*|sink\w*)\b/i, "up and down"],
  [/\b(forwards?|ahead)\b/i, /\b(backwards?|back|behind)\b/i, "forward and back"],
  [/\b(straight\w*|unbend)\b/i, /\b(bend\w*|bent|fold\w*)\b/i, "straight and bent"],
  [/\b(inwards?|inside)\b/i, /\b(outwards?|outside)\b/i, "inwards and outwards"],
  [/\bbefore\b/i, /\bafter\b/i, "before and after"],
  [/\b(more|increase\w*)\b/i, /\b(less|fewer|reduc\w*)\b/i, "more and less"],
  [/\b(slow\w*)\b/i, /\b(fast\w*|quick\w*)\b/i, "slow and fast"],
  [/\b(tight\w*|squeez\w*|firm\w*)\b/i, /\b(loos\w*|relax\w*|soft\w*)\b/i, "tight and loose"],
  [/\b(little|small\w*|pinky) toes?\b/i, /\b(big|great|thumb) toes?\b|\bthumbs?\b/i, "the little toe and the big toe"],
];
const aside = (s: string) => s.replace(/\b(lower|upper|middle|mid) back\b/gi, "spine").replace(/\blower (part of (?:the|your) )?(legs?|arms?)\b/gi, "$2").replace(/\b(slow(?:s|ing)?) down\b/gi, "slow").replace(/\b(wake|get|got|warm\w*|end\w*|give) up\b/gi, "$1").replace(/\bbreath\w* (in|out)\b/gi, "breath").replace(/\bback (knee|leg|foot|heel|toes?|thigh|hip|arm)\b/gi, "rear $1").replace(/\b(your|the|my) back\b/gi, "spine");
const breaths = (s: string) => [...s.matchAll(/\b(inhal\w*|breath\w*(?: \w+){0,2} in(?:to|side|ward)?s?\b|in[- ]breath)|\b(exhal\w*|breath\w*(?: \w+){0,2} out(?:side|ward)?s?\b|out[- ]breath)/gi)].map((m) => (m[1] ? "in" : "out")).filter((x, i, all) => x !== all[i - 1]).join();
const sides = (s: string) => new Map([...s.toLowerCase().matchAll(/\b(left|right) (?:side )?(hand|arm|leg|foot|knee|elbow|shoulder|heel|side|palm|thigh|hip)s?\b/g)].map((m) => [m[2].replace("foot", "leg").replace("arm", "hand"), m[1]]));
/** Parts of the body that no language here mixes up. A foot and a leg share a word in many of them, and so do an arm and a hand. */
const PARTS: [string, RegExp][] = [
  ["knee", /\bknees?\b|\bkneel/i], ["elbow", /\belbows?\b/i], ["heel", /\bheels?\b/i], ["wrist", /\bwrists?\b/i], ["ankle", /\bankles?\b/i], ["shoulder", /\bshoulders?\b/i], ["chest", /\bchest\b|\bribs?\b|\brib ?cage\b/i], ["neck", /\bnecks?\b|\bnape\b/i],
  ["thigh", /\bthighs?\b/i], ["calf", /\bcal(?:f|ves)\b|\bshins?\b|\blower (?:part of (?:the|your) )?legs?\b/i], ["belly", /\bbelly\b|\bstomach\b|\babdom\w*|\btummy\b|\bcore\b|\bnavel\b/i], ["toes", /\btoes?\b|\bballs? of\b|\bforefoot\b|\bfront (?:part )?of (?:the|your) f(?:oo|ee)t\b|\bfingers?\b/i], ["palm", /\bpalms?\b|\bhands?\b/i],
];

/** Between steps 2 and 3: what the English that came back says differently, as far as words alone show. */
export function drift(en: string, back: string, kind: Kind): string | null {
  const a = aside(en), b = aside(back);
  const has = amounts(en), got = amounts(back), lost = [...has].filter((n) => !got.has(n)), added = [...got].filter((n) => !has.has(n));
  if (lost.length && added.length) return `The number changed: ${lost.join(", ")} became ${added.join(", ")}.`;
  if (kind !== "screen" && lost.some((n) => n > 2)) return `The number ${lost.join(", ")} is gone.`;
  if (added.some((n) => n > 2)) return `It names a number the line doesn't: ${added.join(", ")}.`;
  if (FIRM.test(en) && !NOT.test(back)) return "The 'not' is gone, so it says the opposite.";
  if (kind !== "screen" && FIRM.test(back) && !NOT.test(en) && !/\b(stays?|still)\b/i.test(en)) return "It says 'not' where the line doesn't.";
  if (/\bstop\b/i.test(en) && !/\b(stop\w*|halt|pause|wait|hold|enough|end|quit)\b/i.test(back)) return "The 'stop' is gone.";
  const x = breaths(en), y = breaths(back);
  if (x && y && x !== y) return "Breathing in and breathing out are mixed up.";
  const mine = sides(en), theirs = sides(back);
  const order = (t: string) => [...t.toLowerCase().matchAll(/\b(left|right)\b/g)].map((m) => m[1]).join();
  if (!(order(en).includes(",") && order(en) === order(back))) for (const [part, side] of mine) if (theirs.has(part) && theirs.get(part) !== side) return `Left and right are swapped for the ${part}.`;
  if (/\bleft\b/i.test(en) && !/\bright\b/i.test(en) && /\bright\b/i.test(back) && !/\bleft\b/i.test(back)) return "It says right, not left.";
  if (mine.size && [...mine.values()].every((s) => s === "right") && /\bleft\b/i.test(back) && !/\bright\b/i.test(back)) return "It says left, not right.";
  if (/\bleft out\b/i.test(en) && /\bleft[- ](side|hand)\b|\b(on|to) (the|your) left\b/i.test(back)) return "Left out means skipped, not the left side.";
  if (/\{\w+\} of \{\w+\}/.test(en) && !/\b(of|out of|from|in|among|total)\b|\//i.test(back)) return "It has lost the 'of': which one, out of how many.";
  if (kind === "screen") return null;
  for (const [p, q, what] of PAIRS) for (const [one, other] of [[p, q], [q, p]]) if (one.test(a) && !other.test(a) && other.test(b) && !one.test(b)) return `Mixes up ${what}.`;
  for (const [part, word] of PARTS) if (word.test(en) && !word.test(back)) return `The ${part} isn't named.`;
  for (const [asked, said, which] of WHICH) if (asked.test(en) && !said.test(back)) return `It doesn't say ${which}.`;
  if (/\b(bend\w*|bent|arch\w*|lean\w*|tilt\w*)\b/i.test(back) && !/\b(bend\w*|bent|arch\w*|lean\w*|tilt\w*|fold\w*|hing\w*|curl\w*|dip\w*|kneel\w*|bow\w*|sit\w*back|round\w*|curv\w*|tip\w*|cav\w*|sag\w*|crouch\w*|soft\w*|squat\w*|reach\w*down|against|roll\w*)\b/i.test(en)) return "It says to bend, which the line doesn't.";
  return null;
}

/** Small words that decide which one is meant. */
const WHICH: [RegExp, RegExp, string][] = [
  [/\b(little|pinky) toe/i, /\b(little|small\w*|pinky|fifth|last) (toe|finger)/i, "the little toe"], [/\bbig toe/i, /\b(big|great|large) toe|\bthumb/i, "the big toe"],
  [/\bfront (knee|heel|foot|leg|thigh|buttock|toes?)\b/i, /\b(front|forwards?|leading)\b/i, "the front one"], [/\bback (knee|heel|foot|leg|thigh|toes?)\b/i, /\b(back|rear|behind|hind)\b/i, "the back one"],
  [/\bhalf\b/i, /\b(half\w*|middle|midway)\b/i, "half"], [/\b(other|opposite) (side|hand|arm|leg|foot|knee)\b/i, /\b(other|opposite|second|another|different)\b/i, "the other one"],
];

const plain = (s: string) => s.normalize("NFC").toLowerCase().replace(/[\u200b-\u200d]/g, "").replace(/[^\p{L}\p{M}\p{N}]+/gu, "");
/** How much of two lines is the same, letter by letter. */
export function same(x: string, y: string): number {
  const a = [...plain(x)], b = [...plain(y)]; let row = [0, ...b.map((_, j) => j + 1)];
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; }
  return 1 - row[b.length] / Math.max(a.length, b.length, 1);
}
