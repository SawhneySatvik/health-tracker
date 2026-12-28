"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Taught } from "../shell/languages";

/** Plays one of the coach's recorded lines. The list of recordings is fetched only when somebody asks to hear one. */
export function useHear(on: boolean) {
  const [playing, setPlaying] = useState<Taught | null>(null), sound = useRef<HTMLAudioElement | null>(null), asked = useRef(0);
  const hush = useCallback(() => { asked.current++; sound.current?.pause(); sound.current = null; setPlaying(null); }, []);
  const hear = useCallback(async (language: Taught, words: string) => {
    hush();
    // Made at the tap itself: a phone lets a page speak only from there.
    const mine = asked.current, it = (sound.current = new Audio());
    setPlaying(language);
    const over = () => { if (asked.current === mine) setPlaying(null); };
    it.onended = over; it.onerror = over;
    try {
      const r = await fetch(`/lines/${language}/index.json`), file = r.ok ? ((await r.json()) as Record<string, string>)[words] : undefined;
      if (asked.current !== mine) return;
      if (!file) return over();
      it.src = `/lines/${language}/${file}`; await it.play();
    } catch { over(); }
  }, [hush]);
  // It speaks only while its own scene is here.
  useEffect(() => { if (!on) hush(); }, [on, hush]); // eslint-disable-line react-hooks/set-state-in-effect -- the scene went away
  useEffect(() => () => { sound.current?.pause(); }, []);
  return { playing, hear, hush };
}
