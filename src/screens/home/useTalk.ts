"use client";
import type { Sign } from "@taal/rules";
import { dayOf, type Entry, type PlanItem } from "@taal/store";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { HomeShown, HomeTalk, Kept } from "@/coach/home";
import { lineOf } from "@/coach/lines";
import { sounds } from "@/coach/live";
import { pieces } from "@/coach/pieces";
import { grant, toldAtHome, toLog } from "@/device/logs";
import { known, rememberIt } from "@/device/remember";
import { markDanger } from "@/device/danger";
import type { Held } from "@/device/person";
import { addSaid } from "@/device/sleep";
import { latestNudge, saidNudge } from "@/device/buddy";
import { openTaal, zoneHere } from "@/device/taal";
import type { LogLine, Place } from "@/home-turn";
import { signTries, type CoachTry } from "../coach";
import { useWords, type WordKey } from "../shell/words";
import { changeWords, noWords } from "../week/words";
import type { RealmId } from "./day";
import { logLine } from "./real";
import { dateName, orEnglish } from "../shell/languages";

const nothing = () => () => {};
const WHERE: Record<Place, string> = { week: "/week", library: "/move", medicines: "/you#medicines", progress: "/progress", you: "/you", workout: "/move/now", breathe: "/move/now?do=belly_breath" };
const TRIES: Record<RealmId, WordKey[]> = { move: ["talk.try.plan", "talk.try.move"], food: ["talk.try.food", "talk.try.water"], mind: ["talk.try.mind"], health: ["talk.try.sleep", "talk.try.plan"] };

/** Dishes of the same meal are one log, as long as they are equally sure. */
export function together(lines: LogLine[]): LogLine[] {
  const out: LogLine[] = [];
  for (const l of lines) {
    const same = l.kind === "meal" && out.find((o) => o.kind === "meal" && o.data.slot === l.data.slot && o.happened_at === l.happened_at && o.sure === l.sure);
    if (same) same.data = { ...same.data, items: [...(same.data.items as object[]), ...(l.data.items as object[])] }; else out.push({ ...l });
  }
  return out;
}
/** Writes down what the server read, on this device. Gives back what to say about it. */
export async function keepLines(lines: LogLine[], source: Entry["source"], words: (e: Entry) => string): Promise<Kept> {
  const store = await openTaal(), done: Entry[] = [];
  for (const l of together(lines)) { const log = toLog(l, source); if (log) done.push(await addSaid(store, log, zoneHere())); }
  // A walk that was planned for that day is done now, however it was told.
  for (const e of done) if (e.kind === "workout" && /walk/i.test(e.data.name)) { const item = store.week().find((i) => i.day === e.day && i.kind === "walk" && i.state === "to_do"); if (item) await store.setPlanItem(item.id, "done", e.id); }
  return { words: done.map(words).join(". "), ids: done.map((e) => e.id), check: done.filter((e) => e.sure === "guess").map((e) => e.id) };
}
/** The real talk on the home page. It reads and writes the day on this device, and asks our server for the rest. */
export function useTalk({ held, plan, dish, online, back = false }: { held: Held | null; plan: readonly PlanItem[]; dish: (id: string) => string; online: boolean; /** They are here again after some days. */ back?: boolean }) {
  const { say, language } = useWords(), router = useRouter(), [talk, setTalk] = useState<{ it: HomeTalk; realm: RealmId } | null>(null), [signs, setSigns] = useState(false), latest = useRef({ held, plan, dish, online, back, say, language });
  useEffect(() => { latest.current = { held, plan, dish, online, back, say, language }; });
  const it = talk?.it, open = useRef<HomeTalk | null>(null);
  useEffect(() => () => open.current?.close(), []);
  const shown = useSyncExternalStore<HomeShown | null>(it?.watch ?? nothing, () => it?.shown ?? null, () => null);

  /** Must be called from a tap. */
  const begin = useCallback(async (realm: RealmId, listen: boolean, first?: { sign: Sign }) => {
    const l = orEnglish(latest.current.language), words = (e: Entry) => logLine(e, { held: latest.current.held!, dish: latest.current.dish }, latest.current.say).what;
    const [{ HomeTalk, Mouth, Ears, askHome }, url, store] = await Promise.all([pieces(), sounds(), openTaal()]);
    open.current?.close();
    const weekday = (day: string) => new Intl.DateTimeFormat("en-IN", { weekday: "long", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));
    const dayName = (day: string) => { const today = dayOf(new Date(), latest.current.held!.zone); return day === today ? latest.current.say("home.today").toLowerCase() : new Intl.DateTimeFormat(dateName(l), { weekday: "long", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`)); };
    const made = new HomeTalk({
      ask: askHome, voice: (done) => new Mouth(done), ears: (on) => new Ears(on), language: l, realm, online: () => latest.current.online, alone: (why) => latest.current.say(why === "signal" ? "talk.alone" : "talk.alone.resting"),
      about: () => { const now = latest.current; return toldAtHome({ ...now.held!, now: new Date() }, now.plan, words, weekday, known(store.facts(), new Date())); },
      remember: (it) => rememberIt(store, it, realm, () => ({ ...latest.current.held!, now: new Date() }), latest.current.say),
      keep: (lines, source) => keepLines(lines, source, words),
      sure: async (ids) => { const store = await openTaal(); for (const id of ids) await store.fix(id, {}); },
      undo: async (ids) => { const store = await openTaal(); for (const id of ids) await store.remove(id); },
      async change(wish) {
        const store = await openTaal(), now = latest.current, before = store.week(), r = grant({ ...now.held!, now: new Date() }, before, wish);
        if (r.no) return { ok: false, words: `${noWords(r.no, now.say)} ${now.say("talk.no")}` };
        await store.savePlan(r.plan);
        return { ok: true, words: changeWords(before, r.plan, wish, now.held!.cards, now.say, dayName), back: () => store.savePlan(before) };
      },
      mood: async (is) => { await (await openTaal()).add({ kind: "mood", data: { is }, source: "voice", sure: "said" }); },
      later: async (said) => { await (await openTaal()).add({ kind: "unread", data: { words: said.slice(0, 2000) }, source: "tap", sure: "said" }); },
      go: (place, move) => router.push(place === "workout" && move ? `/move/now?do=${move}` : WHERE[place]),
      danger: (sign) => void markDanger(sign),
      recorded: (w) => url(w, l),
      // Mind begins with them, and with nothing of ours. A buddy's nudge isn't given out after a danger sign.
      hello: async () => {
        if (realm === "mind") return [];
        const n = await latestNudge(); if (n) { saidNudge(n.id); return [lineOf("nudge_from", l), lineOf(`nudge_${n.what}`, l)]; }
        return latest.current.back && realm === "move" ? [lineOf("welcome_back", l)] : [];
      },
    });
    open.current = made; setTalk({ it: made, realm }); setSigns(false); made.begin(listen);
    if (first) made.danger(first.sign);
  }, [router]);

  const tries = useMemo<CoachTry[]>(() => {
    if (!shown || !talk || shown.state === "danger") return [];
    if (signs) return signTries(language, say("try.go.back"));
    if (shown.choices.length) return shown.choices.map((c) => ({ id: `choice:${c.id}`, name: c.is === "answer" ? c.words : say(c.is === "remember" ? "talk.remember.yes" : `talk.${c.is}`) }));
    return [...TRIES[talk.realm].map((k) => ({ id: k, name: say(k) })), { id: "sign", name: say("try.go.sign") }];
  }, [shown, talk, signs, say, language]);
  const tap = (id: string) => {
    if (id === "sign" || id === "back") return setSigns(id === "sign");
    setSigns(false);
    if (id.startsWith("sign:")) return it?.danger(id.slice(5) as Sign);
    return void (id.startsWith("choice:") ? it?.choose(id.slice(7)) : it?.type(say(id as "talk.try.food")));
  };
  const note = !shown || !talk ? undefined : shown.note ? say(`talk.${shown.note}`) : talk.realm === "mind" ? say("talk.mind") : undefined;
  return { it: it ?? null, shown, tries, tap, note, signs, begin };
}

const unread = (held: Held | null) => (held?.entries ?? []).filter((e): e is Entry<"unread"> => e.kind === "unread" && !e.gone);
/** Reads what was typed with no signal, once there is one. Each is read as of the moment it was typed. Danger found then is shown at once. */
export function useUnread(held: Held | null, dish: (id: string) => string, online: boolean, onDanger: (sign: Sign) => void) {
  const { say, language } = useWords(), busy = useRef(false), tried = useRef(new Set<string>()), ids = unread(held).map((e) => e.id).join(" ");
  const latest = useRef({ held, dish, say, onDanger }); useEffect(() => { latest.current = { held, dish, say, onDanger }; });
  useEffect(() => {
    if (!ids || !online || busy.current) return;
    busy.current = true;
    const read = async () => {
      const { askHome } = await pieces(), store = await openTaal();
      for (let e = unread(latest.current.held).find((x) => !tried.current.has(x.id)); e; e = unread(latest.current.held).find((x) => !tried.current.has(x.id))) {
        const { held, dish, say, onDanger } = latest.current, words = (x: Entry) => logLine(x, { held: held!, dish }, say).what, then = { ...held!, now: new Date(e.happened_at) };
        // Once for each time the page opens. What can't be read stays, in the person's own words.
        tried.current.add(e.id);
        const ask = { ...toldAtHome(then, [], words, (d) => d), language: orEnglish(language), realm: "food" as const, now: e.happened_at, only_log: true, aloud: false, said: [] };
        try {
          for await (const x of askHome(ask, { words: e.data.words }, AbortSignal.timeout(30_000))) {
            // Even the next day: someone who wrote it alone at night has still had no answer.
            if (x.is === "danger") { onDanger(x.sign as Sign); await store.remove(e.id); }
            if (x.is === "lines" && x.lines.length && store.all().some((y) => y.id === e.id && !y.gone)) { await store.remove(e.id); await keepLines(x.lines, "tap", words); }
          }
        } catch { /* this one is tried again the next time the page opens. The ones behind it don't wait */ }
      }
    };
    // Two open pages would each write the same thing down.
    void Promise.resolve(navigator.locks ? navigator.locks.request("taal-unread", { ifAvailable: true }, (mine) => (mine ? read() : undefined)) : read()).catch(() => {}).finally(() => { busy.current = false; });
  }, [ids, online, language]);
}
