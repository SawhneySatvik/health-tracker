"use client";
import { useCallback } from "react";
import { orEnglish, type Taught } from "./languages";
import { sayIn, type SayMore, type Table } from "./say";
import { useWords } from "./words";

export { sayIn, type SayMore, type Table } from "./say";

export function useMore<T extends Table>(table: T): { say: SayMore<T>; language: Taught } {
  const { language } = useWords(), l = orEnglish(language);
  const say = useCallback<SayMore<T>>((key, blanks) => sayIn(table, l)(key, blanks), [table, l]);
  return { say, language: l };
}
