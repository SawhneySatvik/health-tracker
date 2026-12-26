import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Icon, type IconName } from "./Icon";
import css from "./parts.module.css";

type Look = { main?: boolean; small?: boolean };
const look = ({ main, small }: Look, more = "") => [css.button, main && css.main, small && css.small, more].filter(Boolean).join(" ");

/** Fills with pixels when pointed at. `main` is the one thing to do on a screen. */
export function Button({ main, small, className, ...rest }: Look & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={look({ main, small }, className)} {...rest} />;
}

/** The same button when it leads to another page. `whole`: that page is loaded anew, because it may reach other places than this one. */
export function ButtonLink({ main, small, href, className, whole, children }: Look & { href: string; className?: string; whole?: boolean; children: ReactNode }) {
  const classes = look({ main, small }, className);
  return whole ? <a className={classes} href={href}>{children}</a> : <Link className={classes} href={href} prefetch={false}>{children}</Link>;
}

/** A square button with only an icon. `name` is what a screen reader says. `round` is for the coach's panel. */
export function IconButton({ icon, name, round, live, plain, className, ...rest }: { icon: IconName; name: string; round?: boolean; live?: boolean; plain?: boolean } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "name">) {
  const classes = [plain ? css.plain : css.icon, round && css.round, live && css.live, className].filter(Boolean).join(" ");
  return <button type="button" className={classes} aria-label={name} title={name} {...rest}><Icon name={icon} size={plain ? 18 : 24} /></button>;
}
