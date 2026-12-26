"use client";
import type { ReactNode } from "react";
import { FieldHost } from "@/field";
import { useKept } from "./keep";
import { useLight } from "./light";
import { useWords } from "./words";

/** What stands behind every page: the field, the light and the language. */
export function Shell({ children }: { children: ReactNode }) {
  const light = useLight(), { say } = useWords();
  useKept();
  return (
    <FieldHost light={light}>
      <a className="skip" href="#words">{say("app.skip")}</a>
      <div className="page">{children}</div>
    </FieldHost>
  );
}
