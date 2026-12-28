"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { SWITCHES } from "@/switches";
import { useWords } from "../shell/words";
import { Help } from "./Help";
import { Icon } from "./Icon";
import { LightSwitch } from "./LightSwitch";
import { Mark } from "./Mark";
import css from "./parts.module.css";

/**
 * The top of every page: the way back, the name that leads home, what the page adds, help, and the light. The same things in the same places everywhere.
 * `to` is where the name leads, `back` where the arrow does. `whole`: those pages are loaded anew.
 */
export function Header({ to = "/", back, whole, always, className, inert, children }: { to?: string; back?: string; whole?: boolean; /** With the arrow also where `flows` is off. */ always?: boolean; className?: string; inert?: boolean; children?: ReactNode }) {
  if (!SWITCHES.flows && always && back) return <header className={className} inert={inert}><span className={css.way}><Back to={back} whole={whole} /><Mark href={to} whole={whole} /></span>{children}<LightSwitch /></header>;
  if (!SWITCHES.flows) return <header className={className} inert={inert}><Mark href={to} whole={whole} />{children}<LightSwitch /></header>;
  return (
    <header className={[css.top, className].filter(Boolean).join(" ")} inert={inert}>
      <span className={css.way} data-tight={Boolean(children) || undefined}>{back && <Back to={back} whole={whole} />}<Mark href={to} whole={whole} /></span>
      {children}
      <span className={css.tools}><Help sign={Boolean(children)} /><LightSwitch /></span>
    </header>
  );
}

function Back({ to, whole }: { to: string; whole?: boolean }) {
  const { say } = useWords(), name = say("setup.back"), inside = <Icon name="back" size={18} />;
  return whole ? <a className={css.back} href={to} aria-label={name} title={name}>{inside}</a> : <Link className={css.back} href={to} prefetch={false} aria-label={name} title={name}>{inside}</Link>;
}
