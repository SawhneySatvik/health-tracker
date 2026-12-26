"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { lentSound, type LentSound } from "@/device/lent";
import type { LentLine, LentVoice } from "@/lend-turn";
import { Mouth } from "@/voice/mouth";

/** Which voice the coach has introduced since the app was opened. */
let told: string | null = null;

/** Plays one line of a lent voice, after a tap. The first time, the coach says before it whose voice it is and that a machine made it. */
export function usePlay(voice: LentVoice | null, language: string) {
  const [on, setOn] = useState<LentLine | null>(null), [missing, setMissing] = useState(false), mouth = useRef<Mouth | null>(null), run = useRef(0);
  const stop = useCallback(() => { run.current++; mouth.current?.stop(); setOn(null); }, []);
  useEffect(() => () => { run.current++; mouth.current?.close(); mouth.current = null; }, []);
  /** Must be called from a tap, or phones refuse the sound. */
  const play = async (line: LentLine) => {
    stop(); if (!voice) return;
    const mine = run.current, m = (mouth.current ??= new Mouth(() => setOn(null))), first = told !== voice.id, all: LentSound[] = first ? ["whose", line] : [line], name = (x: LentSound) => `lent:${voice.id}:${language}:${x}`;
    m.open(); setMissing(false); setOn(line);
    const here = await Promise.all(all.map(async (x) => { const sound = await lentSound(voice, language, x); return sound !== null && (await m.have(name(x), sound)) !== null; }));
    if (mine !== run.current) return;
    // Without its introduction it isn't played either.
    if (here.includes(false)) { setOn(null); setMissing(true); return; }
    for (const x of all) await m.line(name(x), "", true);
    if (first) told = voice.id;
  };
  return { on, missing, play, stop };
}
