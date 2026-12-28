import type { ReactNode } from "react";
import css from "./buddy.module.css";

/** One thing that is on or off, and what exactly it does. */
export function Flip({ on, name, text, busy, onFlip, children }: { on: boolean; name: string; text: string; busy?: boolean; onFlip: (on: boolean) => void; children?: ReactNode }) {
  return <li className={css.flip}><label><input type="checkbox" role="switch" checked={on} aria-disabled={busy} onChange={(e) => { if (!busy) onFlip(e.target.checked); }} /><i aria-hidden="true" /><b>{name}</b><span>{text}</span></label>{children}</li>;
}
