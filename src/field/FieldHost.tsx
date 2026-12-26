"use client";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { createField, type Field } from "./field";
import { flatField } from "./flat";
import type { Light } from "./places";

const Context = createContext<Field | null>(null);

/** The page's field, or null until it has started. */
export const useField = () => useContext(Context);

/** Holds the one canvas behind every page, so a picture can re-form as you move from page to page. */
export function FieldHost({ light, children }: { light: Light; children: ReactNode }) {
  const [field, setField] = useState<Field | null>(null);
  // The canvas is made here and thrown away here, so a page that mounts twice never gets a used one.
  const attach = useCallback((host: HTMLDivElement) => {
    const start = { light: document.documentElement.dataset.light === "day" ? "day" : "night" } as const;
    const made = createField(host, start) ?? flatField(host, start);
    setField(made);
    if (process.env.NODE_ENV !== "production") (window as Window & { field?: Field }).field = made;
    return () => { setField(null); made.close(); };
  }, []);
  useEffect(() => { field?.light(light); }, [field, light]);
  return (
    <Context.Provider value={field}>
      <div className="field" ref={attach} aria-hidden="true" />
      {children}
    </Context.Provider>
  );
}
