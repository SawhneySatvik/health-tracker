import "server-only";
import { RouterError, type Caller, type Shaped } from "@taal/sarvam-router";
import { WHO, type PlanAsk, type PlanIdea, type Who } from "@/plan-turn.ts";
import { router } from "../router.ts";
import { brief, choices, ideaOf, type Form } from "./brain.ts";

export interface Outside { ask(p: Shaped, u: { signal?: AbortSignal; deadline: number }): Promise<{ form: Form; credits: number }> }
/** The real one: Sarvam, through the one router. */
export const sarvam = (caller: Caller): Outside => ({
  async ask(p, u) {
    const { value, trace } = await router().coachPropose<Form>(p, caller, u);
    if (typeof value?.look !== "string") throw new Error("The form came back wrong.");
    return { form: value, credits: trace.credits };
  },
});

/** Everything has to be over by then, and the first round leaves room for the second. */
export const ALL = 12_000;
const FIRST = 0.55, TO_SEND = 400;

/** Two rounds: each says what they would change, then each reads the others once. Whoever fails is left out, and what they said before still counts. */
export async function council(ask: PlanAsk, out: Outside, o: { signal?: AbortSignal; now?: () => number; all?: number } = {}): Promise<{ ideas: PlanIdea[]; credits: number }> {
  const now = o.now ?? Date.now, all = o.all ?? ALL, start = now(), failures: unknown[] = []; let credits = 0;
  const those = WHO.flatMap((who) => { const c = choices(who, ask); return c ? [{ who, c }] : []; });
  const turn = async (p: Shaped, until: number) => {
    let bell: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, no) => { bell = setTimeout(() => no(new RouterError("out_of_time", "A specialist took too long.")), Math.max(0, until - now())); });
    try { const r = await Promise.race([out.ask(p, { signal: o.signal, deadline: until }), late]); credits += r.credits; return r.form; } catch (e) { failures.push(e); return null; } finally { clearTimeout(bell); }
  };
  const said = new Map<Who, PlanIdea>(), heard = new Set<Who>();
  await Promise.all(those.map(async ({ who, c }) => { const f = await turn(brief(who, ask, c), start + all * FIRST), idea = f && ideaOf(f, who, ask, c, 1); if (f) heard.add(who); if (idea) said.set(who, idea); }));
  if (those.length && !heard.size) throw failures[0];
  // Frozen here, so that everyone answers the same first round.
  const first = [...said.values()], against: { of: Who; by: Who; why: PlanIdea["why"] }[] = [];
  await Promise.all(those.map(async ({ who, c }) => {
    const others = first.filter((i) => i.from !== who), own = first.find((i) => i.from === who) ?? null;
    if (!heard.has(who) || !others.length) return;
    const f = await turn(brief(who, ask, c, own, others), start + all - TO_SEND); if (!f) return;
    const idea = ideaOf(f, who, ask, c, 2), of = others.find((i) => i.from === f.against), why = c.why.find((w) => w === f.against_why);
    if (idea) said.set(who, own && JSON.stringify([idea.change, idea.day]) === JSON.stringify([own.change, own.day]) ? own : idea); else if ((who === "food" ? f.to : f.do) === (who === "food" ? "none" : "nothing")) said.delete(who);
    if (of && why) against.push({ of: of.from, by: who, why });
  }));
  // An objection is to what was said in the first round. Whoever changed their idea has answered it.
  return { ideas: WHO.flatMap((w) => { const i = said.get(w); return i ? [{ ...i, against: i.round === 1 ? against.filter((a) => a.of === w).map(({ by, why }) => ({ by, why })) : [] }] : []; }), credits };
}
