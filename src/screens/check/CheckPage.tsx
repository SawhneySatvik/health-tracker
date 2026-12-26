"use client";
import type { Card, View } from "@taal/cards";
import { useEffect, useMemo, useRef, useState } from "react";
import { FIRST_LOOK } from "../setup/PersonStep";
import { placeFor } from "../move/workout";
import { Button, LightSwitch, Mark } from "../parts";
import { show, useClear, useStage } from "../shell/useStage";
import css from "./check.module.css";

/** What was said about a movement before. `old` means it moved since then. */
export interface Before { say: "yes" | "fix"; note?: string; old: boolean }
type Batch = "gym" | "dumbbell" | "yoga";
const BATCHES: { id: Batch; name: string }[] = [{ id: "gym", name: "No equipment" }, { id: "dumbbell", name: "Dumbbells" }, { id: "yoga", name: "Yoga and breath" }];
const VIEWS: { id: View; name: string }[] = [{ id: "front", name: "Front" }, { id: "three_quarter", name: "Turned" }, { id: "side", name: "Side" }, { id: "back", name: "Back" }, { id: "above", name: "Above" }];
const batchOf = (c: Card): Batch => (c.group === "breath" ? "yoga" : c.group);

/** Satvik's own page, in English only: every movement, its mistakes, and a yes or a fix. Only on the builder's computer. */
export function CheckPage({ cards, said }: { cards: Card[]; said: Record<string, Before> }) {
  const [batch, setBatch] = useState<Batch>("gym"), [answers, setAnswers] = useState(said), [who, setWho] = useState<"woman" | "man">("woman"), [failed, setFailed] = useState(false);
  const list = useMemo(() => cards.filter((c) => batchOf(c) === batch).toSorted((a, b) => a.names.en.localeCompare(b.names.en)), [cards, batch]);
  const settled = (id: string) => Boolean(answers[id] && !answers[id].old);
  const [id, setId] = useState<string>(() => list.find((c) => !said[c.id] || said[c.id].old)?.id ?? list[0].id), at = Math.max(0, list.findIndex((c) => c.id === id)), card = list[at];
  const [note, setNote] = useState(answers[id]?.note ?? "");
  const { stage, body } = useStage({ person: FIRST_LOOK[who], first: card, place: placeFor(card) }), column = useRef<HTMLElement>(null), playing = useRef(id);
  useClear(stage, column);
  useEffect(() => { if (body !== "ready" || !stage.current || playing.current === card.id) return; playing.current = card.id; show(stage.current, card); }, [body, card, stage]);

  const open = (next: string) => { setId(next); setNote(answers[next]?.note ?? ""); setFailed(false); };
  const other = (to: Batch) => { const l = cards.filter((c) => batchOf(c) === to).toSorted((a, b) => a.names.en.localeCompare(b.names.en)); setBatch(to); open((l.find((c) => !settled(c.id)) ?? l[0]).id); };
  const answer = async (say: "yes" | "fix") => {
    const ok = await fetch("/api/parts/moves", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: card.id, say, ...(say === "fix" && note.trim() ? { note: note.trim() } : {}) }) }).then((r) => r.ok, () => false);
    if (!ok) return setFailed(true);
    setAnswers((a) => ({ ...a, [card.id]: { say, note: say === "fix" ? note.trim() : undefined, old: false } }));
    const next = [...list.slice(at + 1), ...list.slice(0, at)].find((c) => !settled(c.id)); if (next) open(next.id);
  };
  const step = (by: number) => open(list[(at + by + list.length) % list.length].id), now = answers[card.id], yes = cards.filter((c) => answers[c.id]?.say === "yes" && !answers[c.id].old).length;

  return (
    <div className={css.page}>
      <div className={css.turn} onPointerMove={(e) => { if (e.buttons || e.pointerType === "touch") stage.current?.turn(e.movementX * 0.011); }} aria-hidden="true" />
      <main id="words" ref={column} className={css.column}>
        <header className={css.header}><Mark href="/home" /><LightSwitch /></header>
        <section className={css.all}>
          <div className={css.row} role="group" aria-label="Which movements">{BATCHES.map((b) => { const all = cards.filter((c) => batchOf(c) === b.id); return <button key={b.id} type="button" aria-pressed={batch === b.id} onClick={() => other(b.id)}>{b.name} <small>{all.filter((c) => settled(c.id)).length}/{all.length}</small></button>; })}</div>
          <h1>{card.names.en}</h1>
          <p className={css.goal}>{card.goal}</p>
          <p className={css.state} role="status">{failed ? "That wasn't saved. Is the server still running?" : now?.old ? "You said yes, and it has moved since. Look again." : now?.say === "yes" ? "You said yes." : now?.say === "fix" ? "To be fixed." : "Not looked at yet."}</p>
          <div className={css.row} role="group" aria-label="Look from">{VIEWS.map((v) => <button key={v.id} type="button" onClick={() => stage.current?.player?.look(v.id)}>{v.name}</button>)}</div>
          <div className={css.row} role="group" aria-label="Who">{(["woman", "man"] as const).map((w) => <button key={w} type="button" aria-pressed={who === w} onClick={() => setWho(w)}>{w === "woman" ? "Woman" : "Man"}</button>)}<button type="button" onClick={() => show(stage.current!, card)} disabled={body !== "ready"}>Play again</button></div>
          <h2>Common mistakes</h2>
          <ul className={css.wrong}>{card.mistakes.map((m) => <li key={m.id}><button type="button" disabled={body !== "ready"} onClick={() => stage.current?.obey({ do: "show_mistake", id: m.id })}>{m.looks}</button></li>)}</ul>
          <label className={css.note}><span>What is wrong with it?</span><input value={note} maxLength={400} onChange={(e) => setNote(e.target.value)} placeholder="Only for a fix" autoComplete="off" /></label>
          <div className={css.do}><Button main onClick={() => void answer("yes")}>Yes, use it</Button><Button onClick={() => void answer("fix")}>Fix it</Button><Button small onClick={() => step(-1)}>Back</Button><Button small onClick={() => step(1)}>Next</Button></div>
          <p className={css.count}>{yes} of {cards.length} can go in the app.</p>
        </section>
      </main>
    </div>
  );
}
