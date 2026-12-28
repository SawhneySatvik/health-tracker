"use client";
import { useEffect, useRef, useState } from "react";
import type { Card, View } from "@taal/cards";
import { FIRST, LiveStage, PLACES, SKINS, WEAR, type PlaceName, type Quality } from ".";

const VIEWS: View[] = ["front", "three_quarter", "side", "back", "above"];
type Tool = { stage: LiveStage; cards: Card[] };

/** The live body with nothing around it: pick a movement, a side, a person and a place. */
export function Bench({ cards }: { cards: Card[] }) {
  const host = useRef<HTMLDivElement>(null), stage = useRef<LiveStage | null>(null);
  const [id, setId] = useState(cards.find((c) => c.id === "squat")?.id ?? cards[0].id), [who, setWho] = useState<"woman" | "man">("man"), [place, setPlace] = useState<PlaceName>("lake"), [day, setDay] = useState(false), [ready, setReady] = useState(false), [ms, setMs] = useState(0);
  const card = cards.find((c) => c.id === id)!;

  useEffect(() => {
    const quality: Quality = (["light", "flat"] as const).find((q) => q === new URLSearchParams(location.search).get("q")) ?? "full", made = LiveStage.make(quality);
    stage.current = made; made.canvas.style.cssText = "width:100%;height:100%;display:block"; host.current!.append(made.canvas);
    (window as Window & { bench?: Tool }).bench = { stage: made, cards };
    let raf = 0, on = true, spent = 0, n = 0;
    void made.open({ person: FIRST.man, place: "lake", light: "night" }).then(() => { if (on) { made.play(cards.find((c) => c.id === "squat") ?? cards[0], { reps: 99 }); made.player!.start(); setReady(true); } });
    const loop = () => { raf = requestAnimationFrame(loop); const t = performance.now(); if (made.live.fresh()) { spent += performance.now() - t; if (++n === 60) { setMs(Math.round((spent / n) * 10) / 10); spent = n = 0; } } };
    raf = requestAnimationFrame(loop);
    return () => { on = false; cancelAnimationFrame(raf); made.canvas.remove(); made.close(); };
  }, [cards]);
  useEffect(() => { if (ready) { stage.current?.play(card, { reps: 99 }); stage.current?.player?.start(); } }, [card, ready]);
  useEffect(() => { if (ready) void stage.current?.wear(FIRST[who]); }, [who, ready]);
  useEffect(() => { if (ready) stage.current?.lighting(place, day ? "day" : "night"); }, [place, day, ready]);

  const pick = { background: "none", border: "1px solid var(--line)", color: "inherit", padding: "6px 10px", font: "inherit" } as const;
  return (
    <main id="main" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 320px", gap: 24, padding: 24, position: "relative", zIndex: 2, background: "var(--page)", minHeight: "100dvh" }}>
      <div ref={host} style={{ aspectRatio: "1", maxHeight: "calc(100dvh - 48px)" }} onPointerMove={(e) => { if (e.buttons) stage.current?.turn(e.movementX * 0.01); }} />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignContent: "start" }}>
        <select style={pick} value={id} onChange={(e) => setId(e.target.value)}>{cards.map((c) => <option key={c.id} value={c.id}>{c.names.en}</option>)}</select>
        {VIEWS.map((v) => <button key={v} style={pick} onClick={() => stage.current?.player?.look(v)}>{v}</button>)}
        {(["man", "woman"] as const).map((w) => <button key={w} style={pick} aria-pressed={who === w} onClick={() => setWho(w)}>{w}</button>)}
        {(Object.keys(PLACES) as PlaceName[]).map((p) => <button key={p} style={pick} aria-pressed={place === p} onClick={() => setPlace(p)}>{p}</button>)}
        <button style={pick} aria-pressed={day} onClick={() => setDay(!day)}>day</button>
        {card.mistakes.map((m) => <button key={m.id} style={pick} onClick={() => stage.current?.obey({ do: "show_mistake", id: m.id })}>{m.id}</button>)}
        {card.moments.map((m) => <button key={m.id} style={pick} onClick={() => stage.current?.obey({ do: "show", moment: m.id, light: m.muscles.main[0] })}>{m.id}</button>)}
        <small style={{ width: "100%" }}>{ms} ms a picture. {Object.keys(SKINS).length} skins, {Object.keys(WEAR).length} sets of clothes.</small>
      </div>
    </main>
  );
}
