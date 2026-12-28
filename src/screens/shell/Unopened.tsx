"use client";
import { useEffect } from "react";
import type { Taal } from "@/device/taal";
import { useField } from "@/field";
import { Button, ButtonLink } from "../parts";
import css from "./unopened.module.css";
import { useWords } from "./words";

/** The page's own words can't be shown. Either it is still on its way, or it went wrong and one button tries again. A browser that keeps nothing is told so, since trying again won't help there. */
export function Unopened({ failed, wait = "home.loading", small, scene = true }: { failed: Taal["failed"]; wait?: "home.loading" | "setup.loading"; small?: boolean; /** The page has a picture of its own. */ scene?: boolean }) {
  const { say } = useWords(), field = useField(), Title = small ? "p" : "h1";
  // Nobody can be shown without the movements, but the lake can.
  useEffect(() => { if (failed && scene && field) void field.go("reeds"); }, [failed, scene, field]);
  if (!failed) return <Title tabIndex={small ? undefined : -1}><span role="status">{say(wait)}</span></Title>;
  const kept = failed === "store";
  return <>
    <Title tabIndex={small ? undefined : -1}><span role="alert">{say(kept ? "state.nothing_kept" : "home.error")}</span></Title>
    <div className={css.do}>
      <Button main onClick={() => location.reload()}>{say("state.try_again")}</Button>
      {kept && <ButtonLink href="/try">{say("move.setup.try")}</ButtonLink>}
    </div>
  </>;
}
