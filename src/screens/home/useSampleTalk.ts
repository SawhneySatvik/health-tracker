"use client";
import type { Sign } from "@taal/rules";
import { useEffect, useMemo, useState } from "react";
import { markDanger } from "@/device/danger";
import { useWords } from "../shell/words";
import { AWAY, sampleTalk, type Talk, type TalkActions } from "./sampleTalk";

/**
 * What opens on the home page before setup. It says at once that this is a sample and that nobody is listening, so no one tells a microphone that isn't on that their chest hurts.
 * Nothing that is typed is recorded or sent. It is still checked for danger on this device, because someone may mean it, and then the rest of the day is quiet here as after any other sign.
 */
export function useSampleTalk(): { talk: Talk; actions: TalkActions } {
  const { say, language } = useWords(), [talk, setTalk] = useState<Talk>(AWAY), [shown] = useState<{ sign: Sign | null }>(() => ({ sign: null }));
  const actions = useMemo(() => sampleTalk({ set: setTalk, language, cannot: say("sample.talk.cannot"), shown, mark: (sign: Sign) => void markDanger(sign).catch(() => { /* the help is on the screen all the same */ }) }), [language, say, shown]);
  useEffect(() => actions.stop, [actions]);
  return { talk, actions };
}
