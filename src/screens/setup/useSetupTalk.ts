"use client";
import { lowersSugar, type Sign } from "@taal/rules";
import type { Profile } from "@taal/store";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { HomeShown, HomeTalk } from "@/coach/home";
import { setupLine } from "@/coach/lines";
import { sounds } from "@/coach/live";
import { pieces } from "@/coach/pieces";
import { markDanger } from "@/device/danger";
import { openTaal } from "@/device/taal";
import type { Asking } from "@/setup-turn";
import { signTries, type CoachTry } from "../coach";
import { orEnglish } from "../shell/languages";
import { useWords } from "../shell/words";
import { choices, nextAsk, PAGE, startAt, take, type Asked } from "./answers";
import { FIRST_LOOK } from "./PersonStep";
import { tooYoung, type Step } from "./steps";

const nothing = () => () => {};
/** Setup by talking. The coach asks the same questions as the pages, and an answer changes the same things. */
export function useSetupTalk({ profile, step, onLeave, note }: { profile: Profile | null; step: Step | null; onLeave: (to: Step) => void; /** Where their voice and their answers go. */ note: string }) {
  const { say, language } = useWords(), [talk, setTalk] = useState<HomeTalk | null>(null), [asking, setAsking] = useState<Asking | null>(null), [signs, setSigns] = useState(false), latest = useRef({ say, onLeave });
  useEffect(() => { latest.current = { say, onLeave }; });
  const open = useRef<HomeTalk | null>(null);
  useEffect(() => () => open.current?.close(), []);
  const shown = useSyncExternalStore<HomeShown | null>(talk?.watch ?? nothing, () => talk?.shown ?? null, () => null);

  /** Must be called from a tap. */
  const begin = useCallback(async (listen: boolean) => {
    const l = orEnglish(language);
    const [{ HomeTalk, Mouth, Ears, askSetup }, url, store] = await Promise.all([pieces(), sounds(), openTaal()]);
    open.current?.close();
    let asked: Asked = startAt(step && step !== "week" ? step : "goal", store.profile()), now = nextAsk(store.profile(), asked);
    const move = () => { now = nextAsk(store.profile(), asked); setAsking(now); return !now && tooYoung(store.profile().birth_year) ? latest.current.say("setup.about.adult") : setupLine(now ?? "over", l); };
    const made: HomeTalk = new HomeTalk({
      language: l, realm: "health", voice: (done) => new Mouth(done), ears: (on) => new Ears(on), online: () => navigator.onLine, alone: (why) => latest.current.say(why === "signal" ? "setup.talk.alone" : "setup.talk.resting"),
      ask: ({ language, now: at, said, saying }, words, signal) => { const p = store.profile(); return askSetup({ language, now: at, said, asking: now ?? "person", lowers_sugar: lowersSugar(p.medicines) || p.concerns.some((c) => /diabetes/.test(c.what) && c.state !== "gone"), ...(saying && { saying }) }, words, signal); },
      about: () => ({ zone: "Asia/Kolkata", medicines: store.profile().medicines, lowers_sugar: store.profile().concerns.some((c) => /diabetes/.test(c.what) && c.state !== "gone"), meals: null, usual: {}, about: { name: null, goal: null, gate: "doctor", careful: [], facts: [], knows: [], week: [] } }),
      setup: {
        first: move, alone: (q) => q === setupLine("health", l),
        async take(fill) {
          const p = store.profile(), before = { asked, change: { name: p.name, birth_year: p.birth_year, look: p.look, setup: p.setup, concerns: p.concerns, medicines: p.medicines } }, r = take(p, asked, now ?? "goal", fill, latest.current.say);
          const body = fill.body && { look: FIRST_LOOK[fill.body] };
          await store.saveProfile({ ...r.change, ...body }); asked = r.asked;
          const did = [r.did, fill.body && latest.current.say(`try.${fill.body}`)].filter(Boolean).join(". "), next = move();
          return { did, next, over: now === null, ...(did && { back: async () => { await store.saveProfile(before.change); asked = before.asked; } }) };
        },
      },
      // None of these come up in setup.
      keep: async () => ({ words: "", ids: [], check: [] }), sure: async () => {}, undo: async () => {}, change: async () => ({ ok: false, words: "" }), mood: async () => {}, remember: async () => null, later: async () => {},
      go: () => latest.current.onLeave("week"), danger: (sign) => void markDanger(sign), recorded: (w) => url(w, l),
    });
    open.current = made; setTalk(made); setSigns(false); setAsking(now); made.begin(listen);
  }, [language, step]);

  const answers = useMemo(() => (asking && profile ? choices(asking, profile, say) : []), [asking, profile, say]);
  const tries = useMemo<CoachTry[]>(() => {
    if (!shown || shown.state === "danger") return [];
    if (signs) return signTries(language, say("try.go.back"));
    return [...answers.map(({ id, name }) => ({ id: `answer:${id}`, name })), ...shown.choices.filter((c) => c.is === "undo").map((c) => ({ id: `choice:${c.id}`, name: say("talk.undo") })), { id: "sign", name: say("try.go.sign") }];
  }, [shown, signs, answers, language, say]);
  const tap = (id: string) => {
    if (id === "sign" || id === "back") return setSigns(id === "sign");
    setSigns(false);
    if (id.startsWith("sign:")) return talk?.danger(id.slice(5) as Sign);
    if (id.startsWith("choice:")) return talk?.choose(id.slice(7));
    const a = answers.find((x) => `answer:${x.id}` === id); if (a) talk?.give(a.fill);
  };
  /** Closing it goes on with the page of the question that was open. */
  const leave = () => { setSigns(false); talk?.leave(); if (asking) onLeave(PAGE[asking]); };
  // Whoever tells their year here never sees the page that says who Taal is for.
  return { it: talk, shown, tries, signs, tap, begin, leave, note: asking === "about" ? `${say("setup.about.adult")} ${note}` : note };
}
