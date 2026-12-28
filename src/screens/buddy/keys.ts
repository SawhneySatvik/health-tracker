// What this phone keeps of the links friends sent it. It is small, because an old phone brings it along.
// The link that was sent opens a pair only until somebody says yes. With the yes the phone makes a key of its own, and that is what it shows from then on.

/** `token`: what this phone shows our server. `on`: they had said yes once, so an end is an end, and not a link that never opened anything. `from`: the link that was sent, so that a tap on the old message still finds its key here.
 * `next`: the key for a yes that is on its way. It is kept before the question goes out: if the answer gets lost, nobody else can open what this phone said yes to. */
export interface Kept { token: string; on: boolean; from?: string; next?: string }
/** `taal.with` is the one that was open last, and TogetherPage reads it too. The others are those with a yes, because their key is nowhere else. */
const KEPT = "taal.with", MORE = "taal.with.more", MOST = 5;
let held: Kept[] = [];
function all(): Kept[] { try { const one = JSON.parse(localStorage.getItem(KEPT) ?? "null") as Kept | null, more = JSON.parse(localStorage.getItem(MORE) ?? "[]") as Kept[]; return one || more.length ? [...(one ? [one] : []), ...more] : held; } catch { return held; } }
function write(next: Kept[]) {
  held = next = next.slice(0, 1 + MOST);
  try { if (next[0]) localStorage.setItem(KEPT, JSON.stringify(next[0])); else localStorage.removeItem(KEPT); if (next[1]) localStorage.setItem(MORE, JSON.stringify(next.slice(1))); else localStorage.removeItem(MORE); } catch { /* a private window: the link works until it closes */ }
}
/** The one to open without a link. */
export const kept = (): Kept | null => all()[0] ?? null;
/** What this phone has for a link: the link itself, or the key that took its place. */
export const keptFor = (link: string): Kept | null => all().find((k) => k.token === link || k.from === link) ?? null;
export const keep = (k: Kept) => write([k, ...all().filter((o) => o.on && o.token !== k.token && o.token !== k.from)]);
export const drop = (token: string) => write(all().filter((k) => k.token !== token));
/** 32 bytes that nobody can guess, as our server writes its own. */
export const newKey = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
