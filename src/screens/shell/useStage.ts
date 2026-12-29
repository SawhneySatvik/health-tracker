"use client";
import type { Card } from "@taal/cards";
import type { Person } from "@taal/body";
import { useEffect, useRef, useState, type RefObject } from "react";
import { useField, type Field } from "@/field";
import type { LiveStage, PlaceName } from "@/stage";
import { useLight } from "./light";

/** Whoever shows the movements when nobody has chosen yet. */
export const WHO: Person = { shape: "woman", height_cm: 162, build: 0.45, muscle: 0.6, curves: 0.5, skin: "brown", hair: "bun-black", wear: "clay" };
export type StageState = "loading" | "ready" | "missing";
/** What the field shows now, a body or a plate. Only its own page may take it away. */
type Shown = Pick<LiveStage, "live" | "close">;
let onField: Shown | null = null;
/** How finely this device can draw the body. */
export const finest = (field: Field) => (field.kind === "flat" ? "flat" : field.tall || field.kind !== "full" ? "light" : "full");
export const putUp = (field: Field, s: Shown) => { field.live(s.live); onField = s; };
/** The same for a page that comes while another one's picture is still there: that one breaks up into this one, and isn't cut off. */
export const changeTo = (field: Field, s: Shown) => { if (onField && onField !== s) return field.go("live", { turn: () => putUp(field, s) }); putUp(field, s); return field.go("live"); };
/** For a page that is closing. The next page takes the picture over first, then this body goes. */
export const takeDown = (field: Field, s: Shown | null) => setTimeout(() => { if (s && onField === s) { field.live(null); onField = null; } s?.close(); }, 1_600);
/** Moves by itself, over and over, until something else is asked for. `still`: it only stands there, as on a day that is over after a danger sign. */
export const show = (s: LiveStage, card: Card, still = false) => { s.play(card, { reps: 999 }); if (!still) s.player!.start(); };

/**
 * The live body behind a page. It opens with the first movement and closes when the page goes, after the next page has taken the picture over.
 * `person` may change at any time. Nothing is drawn until there is a movement.
 */
export function useStage(o: { person: Person | null; first: Card | null | undefined; place: PlaceName; /** The page changes movement and place by itself, with `field.go`, and may be showing something else. */ own?: { away: boolean }; /** No more moving today: the body stands. */ still?: boolean }): { stage: RefObject<LiveStage | null>; body: StageState } {
  const field = useField(), light = useLight(), [body, setBody] = useState<StageState>("loading");
  const stage = useRef<LiveStage | null>(null), now = useRef({ ...o, light }), worn = useRef("");
  useEffect(() => { now.current = { ...o, light }; });
  const can = Boolean(field && o.person && o.first);

  useEffect(() => {
    if (!field || !can) return;
    let on = true;
    void (async () => {
      const { LiveStage } = await import("@/stage");
      if (!on) return;
      const made = LiveStage.make(finest(field)), { person, place, light } = now.current;
      stage.current = made; worn.current = JSON.stringify(person);
      await made.open({ person: person!, place, light });
      if (!on) return;
      const { first, own, place: here } = now.current;
      if (own) made.become(first!, here); else show(made, first!, now.current.still);
      made.rise();
      putUp(field, made);
      if (!own?.away) await field.go("live");
      if (!on) return;
      setBody("ready");
      // The picture is gone from the graphics card: the place itself stands there, and the page says so. When it comes back, so does the body.
      made.onLost((lost) => {
        if (!on) return; const { own, place: at } = now.current;
        if (lost) { if (!own) void field.go(at, { at_once: true }); field.live(null); setBody("missing"); return; }
        putUp(field, made); if (!own) void field.go("live"); setBody("ready");
      });
    })().catch(() => { if (on) setBody("missing"); });
    return () => {
      on = false;
      const old = stage.current; stage.current = null;
      takeDown(field, old);
    };
  }, [field, can]);
  const place = o.own ? null : o.place;
  useEffect(() => { if (body === "ready") stage.current?.lighting(place ?? stage.current.where, light); }, [body, light, place]);
  const { still = false } = o, stood = useRef(still);
  useEffect(() => { const s = stage.current; if (body !== "ready" || stood.current === still || !s || !now.current.first) return; stood.current = still; show(s, now.current.first, still); }, [body, still]);
  const wanted = JSON.stringify(o.person);
  useEffect(() => { if (body !== "ready" || worn.current === wanted || wanted === "null") return; worn.current = wanted; void stage.current?.wear(JSON.parse(wanted) as Person); }, [body, wanted]);
  return { stage, body };
}

/** Keeps the picture clear of the words, and of the coach when it is here. `column` is the words' own box. */
export function useClear(stage: RefObject<LiveStage | null>, column: RefObject<HTMLElement | null>, panel?: RefObject<HTMLElement | null>) {
  const field = useField();
  useEffect(() => {
    if (!field) return;
    field.over(0.35);
    field.keep(() => {
      const words = column.current?.getBoundingClientRect(), coach = panel?.current?.querySelector("[role=dialog]")?.getBoundingClientRect(), here = coach ? field.orb.here : 0;
      if (!words) return 0;
      if (field.tall) {
        const top = column.current!.lastElementChild!.getBoundingClientRect().top - 6, edge = top + ((coach?.top ?? top) + 16 - top) * here;
        // the picture is as wide as the page, or half as high, and is whole for about this much of it
        stage.current?.room(Math.min(edge - innerHeight * 0.06, innerHeight * 0.4) / Math.max(innerWidth, innerHeight / 2));
        return edge;
      }
      stage.current?.room(1);
      return words.right + 12 + Math.max(0, (coach?.right ?? 0) + 4 - words.right) * here;
    });
    return () => field.keep(null);
  }, [field, stage, column, panel]);
}
