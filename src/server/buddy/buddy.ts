import "server-only";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { sort } from "@taal/rules";
import { BuddyAsk, Invited, Kept, Language, plainName, Shown, Standing, With, WithAsk, type Why } from "@/buddy/shapes.ts";
import { card } from "@/server/cards.ts";
import { pushNudge } from "@/server/push/send.ts";
import { codeOf, door, later, no, read, say, server, signedIn } from "./door.ts";
import { SWITCHES } from "@/switches.ts";

// The buddy. For the person, their own token decides in the database what they may do. For a link, our server asks with the one-way code of its token.
// Whatever comes back goes through the strict list in src/buddy/shapes.ts once more. A field that isn't on it stops the answer.

type Said = { no?: Why } & Record<string, unknown>;
/** The one place where a day of somebody's leaves our server. The database gives the id of the last movement, and its name comes from the approved cards. */
export function shown(seen: unknown, language: Language): Shown | null {
  if (!seen) return null;
  const { last, ...rest } = seen as { last?: string | null };
  return Shown.parse({ ...rest, ...(last !== undefined && { last: named(last, language) }) });
}
type Language = z.infer<typeof Language>;
const named = (id: string | null, language: Language) => { let c; try { c = id ? card(id, language) : null; } catch { c = null; } return c && { id: c.id, name: c.names[language] ?? c.names.en }; };
const known = (id: string) => { try { return card(id) !== null; } catch { return false; } };

function standingOf(said: Said, language: Language): z.infer<typeof Standing> {
  const pair = said.pair as Record<string, unknown> | null;
  return Standing.parse({ ...said, pair: pair && { ...pair, seen_as: shown(pair.seen_as, language), them: shown(pair.them, language) } });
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
        return then(await ask<Said>("change_buddy", { changes: { ...(me && { me }), ...(a.shares !== undefined && { shares: a.shares }), ...(a.shows && { shows: a.shows }), ...(a.quiet_ok !== undefined && { quiet_ok: a.quiet_ok }) } }));
      }
      case "show":
        return say(Kept.parse({ kept: await ask<boolean>("show_buddy", { news: { days: a.days, zone: a.zone, ...(a.plan && { plan: a.plan }), ...(a.last !== undefined && { last: a.last && known(a.last) ? a.last : null }) } }) }));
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
  const { sent, ...view } = said; if (typeof sent === "string") later(() => pushNudge(sent));
  return say(With.parse({ ...view, ...("them" in view && { them: shown(view.them, a.do === "stop" ? "en" : a.language) }) }));
});
