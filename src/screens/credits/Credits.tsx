"use client";
import dynamic from "next/dynamic";
import { useLayoutEffect, useRef } from "react";
import { useField } from "@/field";
import { SWITCHES } from "@/switches";
import { Header } from "../parts";
import { useWords, type WordKey } from "../shell/words";
import soon from "../soon/soon.module.css";
import css from "./credits.module.css";

const CameraThanks = dynamic(() => import("../sight/Thanks").then((m) => m.Thanks));

/** Names and licences stay as their owners write them, in every language. The whole story is in public/ATTRIBUTION.md. */
const THANKS: { what: WordKey; who: string; from: string; licence: string; terms: string }[] = [
  { what: "credits.films", who: "BodyParts3D, © The Database Center for Life Science", from: "https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html", licence: "CC BY 4.0", terms: "https://creativecommons.org/licenses/by/4.0/" },
  { what: "credits.body", who: "MakeHuman", from: "https://github.com/makehumancommunity/mpfb2", licence: "CC0", terms: "https://creativecommons.org/publicdomain/zero/1.0/" },
  { what: "credits.letters", who: "Anek, Ek Type", from: "https://github.com/EkType/Anek", licence: "OFL 1.1", terms: "https://openfontlicense.org" },
  { what: "credits.ears", who: "Silero VAD", from: "https://github.com/snakers4/silero-vad", licence: "MIT", terms: "https://github.com/snakers4/silero-vad/blob/master/LICENSE" },
  { what: "credits.numbers", who: "Number Flow", from: "https://github.com/barvian/number-flow", licence: "MIT", terms: "https://github.com/barvian/number-flow/blob/main/LICENSE.md" },
];

export function Credits() {
  const field = useField(), { say } = useWords(), words = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (!field) return;
    void field.go("bank");
    field.keep(() => { const box = words.current!.getBoundingClientRect(); return field.tall ? box.top - 6 : box.right + 12; });
    return () => field.keep(null);
  }, [field]);
  return (
    <div className={soon.page}>
      <Header back="/" />
      <main id="words" ref={words}>
        <h1>{say("credits.title")}</h1>
        <dl className={css.list}>
          {THANKS.map(({ what, who, from, licence, terms }) => (
            <div key={what}><dt>{say(what)}</dt><dd><a href={from} rel="noreferrer">{who}</a> <a href={terms} rel="noreferrer">{licence}</a></dd></div>
          ))}
          {SWITCHES.camera && <CameraThanks />}
        </dl>
      </main>
    </div>
  );
}
