"use client";
import table from "../../../content/words/new/camera.json";
import { useMore } from "../shell/more";

/** What finds the body, on the page of thanks. Its licence and notice go along with its files, so the link is to our own copy. */
export function Thanks() {
  const { say } = useMore(table);
  return <div><dt>{say("camera.credits")}</dt><dd><a href="https://github.com/google-ai-edge/mediapipe" rel="noreferrer">MediaPipe, Google</a> <a href="/sight/LICENSE.txt">Apache 2.0</a> <a href="/sight/NOTICE.txt">Notice</a></dd></div>;
}
