"use client";
// Once a day, and once a week, four specialists look at the plan and suggest. The rules here decide, and whatever goes wrong leaves the plan as it was.
import { addDays, dayOf, type DeviceStore } from "@taal/store";
import { useEffect } from "react";
import { PlanAnswer, type PlanAsk, type PlanIdea } from "@/plan-turn";
import { useExample } from "./example";
import { askOf, due, mark, seenNow, settle } from "./ideas";
import type { Held } from "./person";
import { heldBy, openTaal, type Taal } from "./taal";

type Send = (ask: PlanAsk) => Promise<PlanIdea[]>;
/** 12 seconds there, and a little for the way. */
const send: Send = async (ask) => {
  const r = await fetch("/api/plan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(ask), signal: AbortSignal.timeout(15_000) });
  if (!r.ok) throw new Error(String(r.status));
  return PlanAnswer.parse(await r.json()).ideas;
};
/** Asks once and never again for the same thing, whatever comes of it. `look` gives the person as they are at that moment: they may have changed their plan while the specialists were thinking. */
export async function meet(store: DeviceStore, look: () => Held | null, language: "en" | "hi", by: Send = send): Promise<boolean> {
  const held = look(), before = store.council(), news = held ? due(held, store.week(), before.tried) : [];
  if (!held || !news.length) return false;
  // Written down first, so that a page closed halfway doesn't ask, and pay, again.
  const kept = { seen: seenNow(held, before.seen, store.week()) }; await store.saveCouncil({ tried: [...before.tried, ...news].slice(-40), ...kept });
  const ideas = await by(askOf(held, store.week(), kept, news.some((m) => m.startsWith("week:")) ? "week" : "day", language)), now = look();
  if (!now || !due(now, store.week(), []).length) return false;
  // Nothing may be waited for between reading the plan and saving it.
  const plan = store.week(), r = settle(now, plan, ideas, kept), saved = r.ideas.some((i) => i.outcome !== "dropped") ? store.savePlan(r.plan) : null, has = new Set(plan.map(mark)), since = addDays(dayOf(now.now, now.zone), -30);
  await saved;
  // What the specialists changed themselves isn't something the person took out.
  await store.saveCouncil({ seen: seenNow(now, kept.seen.filter((s) => !has.has(s)), r.plan), ideas: [...before.ideas.filter((i) => i.day >= since), ...r.ideas] });
  return Boolean(saved);
}

let sitting = false;
/** Lets the specialists look when there is something new and a signal. Belongs on the pages where the plan is shown, never in a workout. */
export function useCouncil(held: Held | null, taal: Taal, language: string) {
  const example = useExample(), waiting = held && taal.store && !example && !sitting ? due(held, taal.plan, taal.store.council().tried).join() : "";
  useEffect(() => {
    if (!waiting || !held) return;
    const go = () => {
      if (sitting || !navigator.onLine) return;
      sitting = true;
      void openTaal().then((s) => meet(s, () => heldBy({ ...taal, profile: s.profile(), entries: s.all(), plan: s.week() }, held.cards), language === "hi" ? "hi" : "en")).catch(() => {}).finally(() => { sitting = false; });
    };
    go(); addEventListener("online", go);
    return () => removeEventListener("online", go);
  }, [waiting]); // eslint-disable-line react-hooks/exhaustive-deps
}
