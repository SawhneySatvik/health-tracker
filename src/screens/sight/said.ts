"use client";
import { useMemo } from "react";
import type { Card } from "@taal/cards";
import { beginsAs, beginsPosed, type Cue, type Unseen } from "@/sight";
import camera from "../../../content/words/new/camera.json";
import watch from "../../../content/words/new/watch.json";
import { useMore } from "../shell/more";

export interface Watched { reps: number; ready: boolean; blind: Unseen | null; cue?: Cue | (string & {}) | null; anew?: boolean; half?: boolean }
type Moving = Pick<Card, "mistakes"> | undefined;
/** What stands beside the camera's picture, for any movement it watches. The squat has words of its own. */
export function useSaid() {
  const { say } = useMore(camera), { say: more } = useMore(watch);
  return useMemo(() => {
    const unseen = (why: Unseen, move: string) => (why === "not_front" ? more("watch.not_front") : why === "hands" ? more("watch.hands") : why === "no_one" && beginsAs(move) === "front" ? more("watch.no_one") : say(`camera.unseen.${why}`));
    const change = (cue: string, card: Moving) => (cue === "chest" || cue === "lower" ? say(`camera.cue.${cue}`) : /* its card also says to keep them low, and that can't be counted */ cue === "arms_half" ? more("watch.cue.arms_half") : (card?.mistakes.find((m) => m.id === cue)?.fix ?? ""));
    const counted = (move: string, n: number) => (move === "squat" ? say("camera.counted", { n }) : more("watch.counted", { n }));
    const still = (move: string, drawn: boolean) => { const as = beginsAs(move); return as === "sit" ? more("watch.sit") : as === "floor" ? more("watch.hold") : drawn && beginsPosed(move) ? more("watch.like") : say("camera.still"); };
    return {
      say, more, counted,
      here: (move: string) => ({ side: say("camera.here"), front: more("watch.here"), sit: more("watch.here.sit"), floor: more("watch.here.floor") })[beginsAs(move)],
      /** How to stand first, then the one thing to change. Empty when there is only the count to say. `drawn`: the outline to stand in is there. */
      line: (s: Watched, move: string, card: Moving, drawn = true) =>
        s.blind ? unseen(s.blind, move) : !s.ready ? still(move, drawn) : (s.cue && change(s.cue, card)) || (s.half ? more("watch.half") : s.anew ? say("camera.anew") : s.reps ? "" : move === "squat" ? say("camera.go") : more("watch.go")),
    };
  }, [say, more]);
}
