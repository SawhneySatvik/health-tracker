import "server-only";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { sort } from "@taal/rules";
import { isAct, named as namesIn } from "@/buddy/closer.ts";
import { CLOSE, isClose, MORE_LINES, NUDGES, OTHER, SHOWS, type Nudge, type Show } from "@/buddy/lists.ts";
import { BuddyAsk, Closer, Invited, Kept, Language, plainName, type Pair, Shown, Standing, With, WithAsk, type Why } from "@/buddy/shapes.ts";
import { foodWords } from "@/server/food.ts";
import { card } from "@/server/cards.ts";
import { pushNudge } from "@/server/push/send.ts";
import { codeOf, door, later, no, read, say, server, signedIn } from "./door.ts";
import { SWITCHES } from "@/switches.ts";
import words from "../../../content/words/new/buddy.json";

// The buddy. For the person, their own token decides in the database what they may do. For a link, our server asks with the one-way code of its token.
// Whatever comes back goes through the strict list in src/buddy/shapes.ts once more. A field that isn't on it stops the answer.

type Said = { no?: Why } & Record<string, unknown>;
/** The one place where a day of somebody's leaves our server. The database gives the id of the last movement, and its name comes from the approved cards. */
export function shown(seen: unknown, language: Language): Shown | null {
  if (!seen) return null;
  const { last, workout, meals, sleep, meds, ...rest } = seen as { last?: string | null } & Partial<Closer>;
  // With the switch off the four aren't answered, whatever was ticked before.
  const four = SWITCHES.close && namesIn({ workout, meals, sleep, meds }, { move: (id) => named(id, language)?.name ?? null, act: (id) => words[`act.${id}`][language], dish: (id) => { const { dishes } = foodWords(language); return Object.hasOwn(dishes, id) ? dishes[id] : null; }, other: words["seen.other"][language] });
  return Shown.parse({ ...rest, ...(last !== undefined && { last: named(last, language) }), ...four });
}
type Language = z.infer<typeof Language>;
const named = (id: string | null, language: Language) => { let c; try { c = id ? card(id, language) : null; } catch { c = null; } return c && { id: c.id, name: c.names[language] ?? c.names.en }; };
const known = (id: string) => { try { return card(id) !== null; } catch { return false; } };

/** What this version of the app doesn't know is left out: a tick or a line from a time when the switch was on. And with the switch on, the two lines the database doesn't name by itself are offered. */
const ticks = (shows: unknown) => (shows as string[]).filter((s) => (SHOWS as readonly string[]).includes(s));
const lines = <T extends Said>(v: T): T => ({ ...v, ...("nudges" in v && { nudges: (v.nudges as { what: Nudge }[]).filter((n) => NUDGES.includes(n.what)) }), ...("can" in v && { can: (v.can as Nudge[]).length ? [...(v.can as Nudge[]), ...MORE_LINES] : [] }) });
function standingOf(said: Said, language: Language): z.infer<typeof Standing> {
  const pair = said.pair as (Said & { mine: { shows: unknown } }) | null;
  return Standing.parse({ ...said, pair: pair && { ...lines(pair), mine: { ...pair.mine, shows: ticks(pair.mine.shows) }, seen_as: shown(pair.seen_as, language), them: shown(pair.them, language) } });
}
/**
 * The four of today, on their way in. Only what is ticked right now, for a buddy who has said yes, goes on to the database, which looks once more. The rest is dropped here and written down nowhere.
 * A dish that isn't in our table becomes "other", and a movement we have no card for is left out, so that no word of anybody's is kept either.
 */
export function onlyTicked(said: Closer, shows: readonly Show[]): Closer {
  const out: Record<string, unknown> = { day: said.day }, { dishes } = foodWords("en");
  for (const part of CLOSE) if (shows.includes(part) && said[part] !== undefined) out[part] = said[part];
  if (out.workout) out.workout = { ...said.workout!, moves: said.workout!.moves.filter((id) => isAct(id) || known(id)) };
  if (out.meals) out.meals = Object.fromEntries(Object.entries(said.meals!).map(([slot, ids]) => [slot, [...new Set(ids!.map((id) => (Object.hasOwn(dishes, id) ? id : OTHER)))]]));
  return out as Closer;
}
const languageOf = (req: Request): Language => { const l = Language.safeParse(new URL(req.url).searchParams.get("language")); return l.success ? l.data : "en"; };
const newToken = () => randomBytes(32).toString("base64url");
/** Somebody can write "I want to die" where a name goes. The page looks before it sends anything, and shows the help that belongs to it. This stands behind it: such a name goes nowhere, and nothing is kept or written down. */
const inDanger = (...typed: (string | undefined)[]) => typed.some((t) => t !== undefined && sort(t).is === "danger");
/** Made plain. Null when nothing is left of it. */
const nameOf = (typed: string | undefined) => { const n = plainName(typed ?? ""); return /\p{L}/u.test(n) ? n : null; };

/** How it stands for whoever asks. */
export const standing = door(SWITCHES.buddy, (req) => signedIn(req, async ({ ask }) => say(standingOf(await ask<Said>("my_buddy"), languageOf(req))), (v) => { v.forget(); return v.answer({ in: false }); }));

export const tell = door(SWITCHES.buddy, async (req) => {
  const a = await read(req, BuddyAsk); if (a instanceof Response) return a;
  const language = languageOf(req);
  return signedIn(req, async ({ ask }) => {
    const now = async () => standingOf(await ask<Said>("my_buddy"), language);
    /** Does it, and says how it stands after. Or why not. */
    const then = async (said: Said | null, token?: string) => (said?.no ? no(said.no) : say(token ? Invited.parse({ token, standing: await now() }) : await now()));
    switch (a.do) {
      case "invite": {
        const me = nameOf(a.me), token = newToken(); if (!me || inDanger(a.me, a.other)) return no("name");
        return then(await ask<Said>("invite_buddy", { link: codeOf(token), me, other: nameOf(a.other), shows: a.shows, quiet_ok: a.quiet_ok, language: a.language, zone: a.zone }), token);
      }
      case "again": { const token = newToken(); return then(await ask<Said>("new_buddy_link", { link: codeOf(token) }), token); }
      case "change": {
        const me = nameOf(a.me); if (a.me !== undefined && (!me || inDanger(a.me))) return no("name");
        // One of the four is switched on only by its own name, and for the friend whose yes this page has in front of it. A whole list can't bring one in. The database looks at both once more.
        const on = a.tick?.on && isClose(a.tick.show), pair = on || a.shows?.some(isClose) ? ((await now()) as { pair?: Pair | null }).pair : null; if (on && (pair?.state !== "on" || pair.until !== a.yes)) return no("none");
        const shows = a.shows?.filter((s) => !isClose(s) || pair?.mine.shows.includes(s));
        return then(await ask<Said>("change_buddy", { changes: { ...(me && { me }), ...(a.shares !== undefined && { shares: a.shares }), ...(shows && { shows }), ...(a.tick && { tick: a.tick }), ...(a.yes && { yes: a.yes }), ...(a.quiet_ok !== undefined && { quiet_ok: a.quiet_ok }) } }));
      }
      case "show": {
        // Asked only when there is something of the four: what is ticked is what our own database says, and not what the device does.
        const pair = a.closer ? (await now()) : null, on = pair?.in && pair.pair?.state === "on" && pair.pair.mine.shares ? pair.pair.mine.shows : [], closer = a.closer && on.some(isClose) ? onlyTicked(a.closer, on) : undefined;
        return say(Kept.parse({ kept: await ask<boolean>("show_buddy", { news: { days: a.days, zone: a.zone, ...(a.plan && { plan: a.plan }), ...(a.last !== undefined && { last: a.last && known(a.last) ? a.last : null }), ...(closer && { closer }) } }) }));
      }
      case "nudge": { const said = await ask<Said>("nudge_buddy", { what: a.what }); if (said.id) later(() => pushNudge(said.id as string)); return then(said); }
      case "seen": await ask("saw_nudges", { ids: a.ids }); return then(null);
      case "stop": await ask("stop_buddy"); return then(null);
      case "take": {
        const me = nameOf(a.me); if (!me || inDanger(a.me)) return no("name");
        return then(await ask<Said>("take_invitation", { link: codeOf(a.token), me, shares: a.shares, shows: a.shows, quiet_ok: a.quiet_ok, zone: a.zone }));
      }
    }
  });
});

/** With the link only, and after the yes with the key of the friend's own device. It never looks at who is signed in, and sets no cookie, so a stranger can't tell one nothing from another. A link that was answered says that, and never whose it was. */
export const withLink = door(SWITCHES.buddy, async (req) => {
  const a = await read(req, WithAsk); if (a instanceof Response) return a;
  const ask = server(); if (!ask) return no("closed");
  if (a.do === "yes" && (inDanger(a.name) || a.key === a.token)) return no(a.key === a.token ? "nothing" : "name");
  const link = codeOf(a.token);
  const said = (await (a.do === "look" ? ask("link_look", { link }) : a.do === "yes" ? ask("link_yes", { link, key: codeOf(a.key), name: nameOf(a.name), zone: a.zone }) : a.do === "nudge" ? ask("link_nudge", { link, what: a.what })
    : a.do === "seen" ? ask("link_saw", { link, ids: a.ids }) : ask("link_stop", { link }))) as Said | null;
  if (!said) return no("nothing");
  if (said.no) return no(said.no);
  const { sent, ...view } = lines(said); if (typeof sent === "string") later(() => pushNudge(sent));
  return say(With.parse({ ...view, ...("shows" in view && { shows: ticks(view.shows).filter((s) => !isClose(s as Show)) }), ...("them" in view && { them: shown(view.them, a.do === "stop" ? "en" : a.language) }) }));
});
