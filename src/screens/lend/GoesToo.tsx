"use client";
import { useLent, voiceIn } from "@/device/lent";
import { useWords } from "../shell/words";

/** Said before a step on the account page that deletes a voice from home as well. Nothing for everyone who has none. */
export function GoesToo() {
  const { say } = useWords(), voice = voiceIn(useLent("if_any"));
  return voice && <p>{say("lend.too", { speaker: voice.speaker })}</p>;
}
