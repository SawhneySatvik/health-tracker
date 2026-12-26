"use client";
import { useState } from "react";
import { LANGUAGES, webName } from "../shell/languages";
import { chooseLanguage, useWords } from "../shell/words";
import css from "./first.module.css";

/** All eleven, each in its own letters. The ones without words yet say so instead of doing nothing. */
export function Languages() {
  const { say, language } = useWords(), [soon, setSoon] = useState<string | null>(null);
  return (
    <div className={css.languages}>
      <p role="status">{soon && say("app.language.soon", { language: soon })}</p>
      <div role="group" aria-label={say("app.language")}>
        {LANGUAGES.map(({ id, name, ready }) => (
          <button key={id} type="button" lang={webName(id)} aria-pressed={id === language} data-ready={ready || undefined}
            onClick={() => { setSoon(ready ? null : name); if (ready) void chooseLanguage(id); }}>{name}</button>
        ))}
      </div>
    </div>
  );
}
