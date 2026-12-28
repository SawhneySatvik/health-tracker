"use client";
import { useState } from "react";
import { byModels, LANGUAGES, webName } from "../shell/languages";
import { chooseLanguage, useWords } from "../shell/words";
import css from "./first.module.css";

/**
 * All eleven, each in its own letters. The ones without words yet say so instead of doing nothing: after a tap, or, on a page that gives this a style of its own, without one.
 */
export function Languages({ className }: { className?: string }) {
  const { say, language } = useWords(), [soon, setSoon] = useState<string | null>(null), plain = className !== undefined;
  return (
    <div className={plain ? `${css.languages} ${className}` : css.languages}>
      <p role="status">{soon ? say("app.language.soon", { language: soon }) : byModels(language) && say("app.language.checked")}</p>
      <div role="group" aria-label={say("app.language")}>
        {LANGUAGES.filter((l) => l.ready || !plain).map(({ id, name, ready }) => (
          <button key={id} type="button" lang={webName(id)} aria-pressed={id === language} data-ready={ready || undefined}
            onClick={() => { setSoon(ready ? null : name); if (ready) void chooseLanguage(id); }}>{name}</button>
        ))}
        {plain && LANGUAGES.map(({ id, name, ready }) => !ready && <span key={id}>{say("app.language.soon", { language: name })}</span>)}
      </div>
    </div>
  );
}
