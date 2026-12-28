"use client";
import type { Look } from "@taal/store";
import { useEffect, useRef, useState } from "react";
import table from "../../../content/words/new/setup.json";
import { Icon } from "../parts";
import { useMore } from "../shell/more";
import { useWords } from "../shell/words";
import css from "./setup.module.css";

/** Where everyone starts. The same two as in `FIRST` on the stage, kept here so that the page needs no 3D to open. */
export const FIRST_LOOK: Record<"woman" | "man", Look> = {
  woman: { shape: "woman", height_cm: 162, build: 0.45, muscle: 0.6, curves: 0.5, skin: "brown", hair: "bun-black", wear: "clay" },
  man: { shape: "man", height_cm: 174, build: 0.45, muscle: 0.65, curves: 0.5, skin: "brown", hair: "short-black", wear: "indigo" },
};
// The colour of each button, close to what the body wears under the lights.
const SKIN = { light: "#e9bd9c", wheat: "#d5a27c", brown: "#b37b55", dark: "#7d5236", deep: "#4f3324" }, HAIR = { black: "#211b1a", brown: "#5a3c2b", grey: "#a5a29d" }, WEAR = { indigo: "#5665a8", clay: "#c26a49", leaf: "#4f8a6d", milk: "#dfd8c8" };
const CUTS = ["short", "bun", "long"] as const;

/** Who moves with you: woman or man, height, build, skin, hair and clothes. The body beside it changes at once. `short`: the two that matter first, and the rest for whoever asks. */
export function PersonStep({ look, onChange, short = false }: { look: Look; onChange: (l: Look) => void; short?: boolean }) {
  const { say } = useWords(), { say: ask } = useMore(table), [all, setAll] = useState(!short), [cut, colour] = look.hair.split("-"), set = (c: Partial<Look>) => onChange({ ...look, ...c });
  const swatches = (label: string, all: Record<string, string>, on: string, tap: (id: string) => void) => (
    <div className={css.row} role="group" aria-label={label}><span>{label}</span>{Object.entries(all).map(([id, c], n) => <button key={id} type="button" className={css.swatch} aria-pressed={on === id} aria-label={say("setup.person.pick", { what: label, n: n + 1 })} style={{ "--it": c } as React.CSSProperties} onClick={() => tap(id)} />)}</div>
  );
  // the button that opened the rest is gone, so whoever goes by keyboard goes on at the first of them
  const rest = useRef<HTMLInputElement>(null), asked = useRef(false);
  useEffect(() => { if (all && asked.current) rest.current?.focus({ preventScroll: true }); }, [all]);
  const hues = Object.entries(HAIR).map(([id, c], n) => <button key={id} type="button" className={css.swatch} aria-pressed={colour === id} aria-label={say("setup.person.pick", { what: say("setup.person.hair"), n: n + 1 })} style={{ "--it": c } as React.CSSProperties} onClick={() => set({ hair: `${cut}-${id}` })} />);
  return (
    <>
      <p>{short ? ask("ask.person") : say("setup.person.text")}</p>
      <div className={css.chips} role="group" aria-label={say("setup.person.shape")}>{(["woman", "man"] as const).map((w) => <button key={w} type="button" aria-pressed={look.shape === w} onClick={() => onChange({ ...FIRST_LOOK[w], skin: look.skin })}>{say(`try.${w}`)}</button>)}</div>
      {short && swatches(say("setup.person.skin"), SKIN, look.skin, (skin) => set({ skin }))}
      {!all && <button type="button" className={css.quiet} aria-expanded={false} onClick={() => { asked.current = true; setAll(true); }}>{ask("ask.more")}<Icon name="more" size={12} /></button>}
      {all && <>
      <label className={css.row}><span>{say("setup.person.height")}</span><input ref={rest} type="range" min={145} max={198} value={look.height_cm} onChange={(e) => set({ height_cm: Number(e.target.value) })} /><output>{say("setup.person.cm", { n: look.height_cm })}</output></label>
      <label className={css.row}><span>{say("setup.person.build")}</span><input type="range" min={0} max={100} value={Math.round(look.build * 100)} onChange={(e) => set({ build: Number(e.target.value) / 100 })} /></label>
      {!short && swatches(say("setup.person.skin"), SKIN, look.skin, (skin) => set({ skin }))}
      <div className={css.row} role="group" aria-label={say("setup.person.hair")}><span>{say("setup.person.hair")}</span><span className={css.words}>{CUTS.map((c) => <button key={c} type="button" aria-pressed={cut === c} onClick={() => set({ hair: `${c}-${colour}` })}>{say(`setup.person.${c}`)}</button>)}</span>{short ? <span className={css.hues}>{hues}</span> : hues}</div>
      {swatches(say("setup.person.wear"), WEAR, look.wear, (wear) => set({ wear }))}
      </>}
    </>
  );
}
