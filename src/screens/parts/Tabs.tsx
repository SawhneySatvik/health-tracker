"use client";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import css from "./parts.module.css";

/** The few choices inside a realm, with a pill that slides to the chosen one. */
export function Tabs<Id extends string>({ tabs, chosen, onChoose, children }: { tabs: readonly { id: Id; name: string }[]; chosen: Id; onChoose: (id: Id) => void; children?: ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = row.current;
    if (!el) return;
    const settle = () => {
      const on = el.querySelector<HTMLElement>("[aria-pressed=true]");
      if (!on) return;
      el.style.setProperty("--at", `${on.offsetLeft}px`);
      el.style.setProperty("--wide", `${on.offsetWidth}px`);
    };
    settle();
    const watch = new ResizeObserver(settle);
    watch.observe(el);
    return () => watch.disconnect();
  }, [tabs, chosen]);
  // one thing left is no choice
  if (tabs.length < 2) return children ? <div className={css.tabrow}>{children}</div> : null;
  return (
    <div className={css.tabrow}>
      <div className={css.tabs} ref={row}>
        <s aria-hidden="true" />
        {tabs.map(({ id, name }) => <button key={id} type="button" aria-pressed={id === chosen} onClick={() => onChoose(id)}>{name}</button>)}
      </div>
      {children}
    </div>
  );
}
