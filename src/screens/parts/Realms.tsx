"use client";
import { useEffect, useRef } from "react";
import css from "./parts.module.css";

export interface Realm<Id extends string> { id: Id; name: string }

/**
 * The four large words. At rest they are drawn in pixels, chosen ones are solid. Moving the mouse onto one and
 * staying chooses it. A word that slides under a still mouse is not chosen: the page moves when a note comes in. `forming` is the word that is still gathering out of the picture.
 */
export function Realms<Id extends string>({ label, realms, chosen, forming, onChoose, wordRef }: { label: string; realms: readonly Realm<Id>[]; chosen: Id; forming?: Id | null; onChoose: (id: Id) => void; wordRef?: (id: Id, el: HTMLElement | null) => void }) {
  const wait = useRef<ReturnType<typeof setTimeout>>(undefined), on = useRef<Id | null>(null);
  const off = () => { clearTimeout(wait.current); on.current = null; };
  useEffect(() => () => clearTimeout(wait.current), []);
  return (
    <div className={css.realms} role="group" aria-label={label}>
      {realms.map(({ id, name }) => (
        <button
          key={id} type="button" aria-pressed={id === chosen} data-forming={id === forming || undefined}
          ref={(el) => { wordRef?.(id, el); }}
          onClick={() => { off(); onChoose(id); }}
          onPointerMove={(e) => { if (e.pointerType !== "mouse" || on.current === id || !(e.movementX || e.movementY)) return; off(); on.current = id; wait.current = setTimeout(() => onChoose(id), 180); }}
          onPointerLeave={off}
        >{name}</button>
      ))}
    </div>
  );
}
