"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Nudge, Standing, Why, With, WithAsk } from "@/buddy/shapes";
import { SWITCHES } from "@/switches";
import { LANGUAGE_KEY } from "../shell/head";
import { shownNow } from "../shell/languages";
import { chooseLanguage } from "../shell/words";
import { askServer } from "./ask";
import { drop, keep, kept, keptFor, newKey, type Kept } from "./keys";

// What stands behind a friend's link. Somebody may open it on an old phone with a weak signal, so this file brings neither the store nor the checker.

/** `used`: somebody has said yes to it, on another phone. `dead`: it opens nothing, or there is a newer one. */
export type At = "wait" | "asked" | "on" | "over" | "said_no" | "used" | "dead" | "own" | "often" | "away" | "closed";
type On = Extract<With, { state: "on" }>;
type Asked = Extract<With, { state: "asked" }>;
export interface Link { at: At; asked: Asked | null; on: On | null; /** The last look didn't get through. What was there before stays. */ old: boolean }

/** The token is out of the address bar before the first question goes out, so that no picture of the screen and no copied address gives it away. */
function fromAddress(): string | null { const token = location.hash.slice(1); if (token) history.replaceState(history.state, "", location.pathname); return token || null; }
const isOwn = (token: string) => { try { return localStorage.getItem("taal.buddy.link") === token; } catch { return false; } };
const hasLanguage = () => { try { return Boolean(localStorage.getItem(LANGUAGE_KEY)); } catch { return false; } };
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

const fresh = new Set<string>(), told = new Set<string>(), EVERY = 30_000;
/** Not seen before this visit. They stay marked until the page is closed, although our server knows already. */
export const cameNew = (id: string) => fresh.has(id);
type NoToken<A> = A extends WithAsk ? Omit<A, "token" | "language" | "key"> : never;

export function useWith(language: string) {
  const [link, setLink] = useState<Link>({ at: "wait", asked: null, on: null, old: false }), now = useRef<Kept | null>(null);
  const asked = useRef(0), answered = useRef(0);
  const ask = useCallback(async function go(what: NoToken<WithAsk>): Promise<Why | null> {
    let mine = now.current; const turn = ++asked.current; if (!mine) return "nothing";
    if (what.do === "yes") keep((now.current = mine = { ...mine, next: mine.next ?? newKey() }));
    const a = await askServer<With>("/api/buddy/with", { ...what, token: mine.token, ...(what.do === "yes" && { key: mine.next }), ...(what.do !== "stop" && { language: shownNow() }) });
    // another link was opened in the meantime, or something asked later has been answered already
    if (now.current?.token !== mine.token || turn < answered.current) return "why" in a ? a.why : null;
    answered.current = turn;
    if ("ok" in a) {
      const it = a.ok;
      if (it.state === "over") { drop(mine.token); now.current = null; setLink((l) => ({ at: l.on ? "over" : "said_no", asked: null, on: null, old: false })); return null; }
      if (it.state === "on") for (const n of it.nudges) if (!n.seen) fresh.add(n.id);
      // from the yes on this phone's own key opens it, and the link that was sent doesn't
      keep((now.current = it.state === "asked" ? { ...mine, on: false } : what.do === "yes" && mine.next ? { token: mine.next, on: true, from: mine.token } : { ...mine, on: true }));
      // the first words are in the language of whoever asked, unless this phone has its own already
      if (it.state === "asked" && !hasLanguage() && it.language !== shownNow()) await chooseLanguage(it.language).catch(() => false);
      setLink(it.state === "on" ? { at: "on", asked: null, on: it, old: false } : { at: "asked", asked: it, on: null, old: false });
      return null;
    }
    const why = a.why;
    if (why === "nothing" || why === "answered") {
      // our own yes went through, and only its answer was lost
      if (why === "answered" && mine.next) { now.current = { token: mine.next, on: false, from: mine.token }; return go({ do: "look" }); }
      // an old message was tapped, and the link this phone knows still works
      drop(mine.token); const other = kept(); if (other) { now.current = other; return go({ do: "look" }); }
      now.current = null; setLink({ at: why === "answered" ? (mine.on ? "dead" : "used") : mine.on ? "over" : mine.from ? "used" : "dead", asked: null, on: null, old: false });
    } else if (what.do === "look") setLink((l) => (l.on || l.asked ? { ...l, old: why !== "often" } : { at: why === "often" || why === "closed" ? why : "away", asked: null, on: null, old: false }));
    return why;
  }, []);

  useEffect(() => {
    const open = () => {
      const token = fromAddress();
      if (token && isOwn(token)) { setLink({ at: "own", asked: null, on: null, old: false }); return; }
      if (token) now.current = keptFor(token) ?? { token, on: false }; else now.current ??= kept();
      if (now.current) void ask({ do: "look" }); else setLink({ at: "dead", asked: null, on: null, old: false });
    };
    const again = () => { if (now.current && document.visibilityState === "visible") void ask({ do: "look" }); };
    open();
    const timer = setInterval(again, EVERY); addEventListener("hashchange", open); addEventListener("focus", again); addEventListener("online", again);
    return () => { clearInterval(timer); removeEventListener("hashchange", open); removeEventListener("focus", again); removeEventListener("online", again); };
  }, [ask]);

  // the last movement is named by our server, so another language means another look
  const spoken = useRef(language);
  useEffect(() => { if (spoken.current === language) return; spoken.current = language; if (now.current?.on) void ask({ do: "look" }); }, [language, ask]);
  // what was in front of someone counts as seen, once
  const unseen = link.on?.nudges.filter((n) => !n.seen).map((n) => n.id).join() ?? "";
  useEffect(() => { const ids = unseen.split(",").filter((id) => id && !told.has(id)); if (!ids.length || document.visibilityState !== "visible") return; ids.forEach((id) => told.add(id)); void ask({ do: "seen", ids }).then((why) => { if (why) ids.forEach((id) => told.delete(id)); }); }, [unseen, ask]);

  return {
    link, token: () => now.current?.token ?? null, look: () => ask({ do: "look" }), nudge: (what: Nudge) => ask({ do: "nudge", what }), stop: () => ask({ do: "stop" }),
    yes: (name: string) => ask({ do: "yes", ...(name && { name }), zone: zone() }),
    /** Taken with their own account: from now on the link opens nothing, and /buddy shows the two of them. */
    taken: () => { if (now.current) drop(now.current.token); now.current = null; },
  };
}

/** Whether somebody with a Taal of their own could take this with their account. Asked only when an invitation is on the screen. */
export function useOwnTaal(asked: boolean): boolean {
  const [can, setCan] = useState(false);
  useEffect(() => { if (!asked || !SWITCHES.buddy) return; let on = true; void askServer<Standing>(`/api/buddy?language=${shownNow()}`).then((a) => { if (on) setCan("ok" in a && a.ok.in && a.ok.agreed && !a.ok.pair); }); return () => { on = false; }; }, [asked]);
  return can;
}
