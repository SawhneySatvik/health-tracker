"use client";
import { SWITCHES } from "@/switches";
import table from "../../../content/words/new/card.json";
import { ButtonLink } from "../parts";
import { useMore } from "../shell/more";

/** The way to the picture of the week. */
export function CardLink() {
  const { say } = useMore(table);
  return SWITCHES.card ? <ButtonLink href="/card">{say("card.open")}</ButtonLink> : null;
}
