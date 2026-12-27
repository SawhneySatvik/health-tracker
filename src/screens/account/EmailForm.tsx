"use client";
import { useState, type ReactNode } from "react";
import { Button } from "../parts";
import form from "../setup/setup.module.css";
import soon from "../soon/soon.module.css";
import { useWords } from "../shell/words";
import css from "./account.module.css";

export type How = "in" | "new";
/** An email address and a password, for a new account or one there is. What is typed goes to our server once and is kept nowhere here. */
export function EmailForm({ how, set, busy, main, send, note, beside }: { how: How; set: (how: How) => void; busy: boolean; main: boolean; send: (email: string, password: string) => void; note: string | null; beside: ReactNode }) {
  const { say } = useWords(), [email, setEmail] = useState(""), [password, setPassword] = useState(""), fresh = how === "new";
  return (
    <form className={css.enter} onSubmit={(e) => { e.preventDefault(); if (!busy) send(email.trim(), password); }}>
      <label className={form.field}><span>{say("account.email")}</span><input type="email" name="email" required maxLength={254} autoComplete="username" autoCapitalize="none" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label className={form.field}><span>{say("account.password")}</span><input type="password" name="password" required minLength={fresh ? 8 : 1} maxLength={72} autoComplete={fresh ? "new-password" : "current-password"} aria-describedby={fresh ? "password-text" : undefined} value={password} onChange={(e) => setPassword(e.target.value)} /></label>
      {fresh && <p id="password-text" className={css.note}>{say("account.password.text")}</p>}
      {/* above the button, so that it is seen on a small phone too */}
      {note && <p className={css.why} role="status">{note}</p>}
      <div className={soon.do}><Button type="submit" main={main} disabled={busy}>{say(fresh ? "account.new" : "account.sign_in")}</Button>{beside}</div>
      <div className={css.more}><button type="button" disabled={busy} onClick={() => set(fresh ? "in" : "new")}>{say(fresh ? "account.have" : "account.new")}</button></div>
    </form>
  );
}
