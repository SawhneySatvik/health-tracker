"use client";
import { useEffect, useState, type RefObject } from "react";
import type { LiveStage, Sign } from "@/stage";
import { SWITCHES } from "@/switches";
import body from "../../../content/words/new/body.json";
import { useMore } from "../shell/more";

const KEPT = "taal.signs", LONG = 6_500, ORDER: readonly Sign[] = ["not", "way", "floor", "working"];
let here: Sign[] = [];
const told = (): Sign[] => { try { return [...here, ...(JSON.parse(localStorage.getItem(KEPT) ?? "[]") as Sign[])]; } catch { return here; } };
const tell = (s: Sign) => { here = [...here, s]; try { localStorage.setItem(KEPT, JSON.stringify([...new Set(told())])); } catch { /* a private window: named once until the page closes */ } };

/** The first time a sign is seen on this device, one short line says what it means. After that the signs speak for themselves. */
export function useSignName(stage: RefObject<LiveStage | null>, on: boolean): string {
  const { say } = useMore(body), [name, setName] = useState<Sign | null>(null);
  useEffect(() => {
    const s = stage.current; if (!SWITCHES.body || !on || !s) return;
    let seen: ReadonlySet<Sign> = new Set(), now: Sign | null = null, timer: ReturnType<typeof setTimeout> | undefined;
    const next = () => { if (now) return; const known = told(); now = ORDER.find((x) => seen.has(x) && !known.includes(x)) ?? null; setName(now); if (now) timer = setTimeout(() => { tell(now!); now = null; next(); }, LONG); };
    const off = s.onSigns((all) => { seen = all; next(); });
    return () => { off(); clearTimeout(timer); setName(null); };
  }, [stage, on]);
  return name ? say(`body.sign.${name}`) : "";
}
