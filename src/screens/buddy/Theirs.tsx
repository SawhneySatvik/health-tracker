import type { ReactNode } from "react";
import css from "./buddy.module.css";

/** A piece of the other one's screen, drawn by the lines that draw it there, and beside it what is never on it. `note`: when they see it. */
export const Theirs = ({ title, note, never, children }: { title: string; note?: string; never: string; children: ReactNode }) => (
  <section className={css.theirs}>
    <h2>{title}</h2>
    <div><div className={css.screen}>{children}{note && <small>{note}</small>}</div><p className={css.never}>{never}</p></div>
  </section>
);
