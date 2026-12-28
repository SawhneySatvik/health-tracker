"use client";
import { useEffect } from "react";
import { Soon } from "@/screens/soon/Soon";

const KEY = "taal.loaded_again";
/** A piece of the page that never arrived, or arrived too late to be used. Loading the page anew gets it. */
const missing = (e: unknown) => /module factory|chunk|dynamically imported|importing a module/i.test(String((e as Error)?.message ?? e));
/** "Try again" loads the page anew. Drawing it once more isn't enough when a piece of it never arrived, and everything a person did is already kept.
 * When only a piece was missing it does so by itself, at most once a minute, so nobody has to understand what happened. */
export default function ErrorPage({ error }: { error: unknown }) {
  useEffect(() => {
    console.error(error); if (!missing(error) || !navigator.onLine) return;
    try { if (Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < 60_000) return; sessionStorage.setItem(KEY, String(Date.now())); } catch { return; }
    location.reload();
  }, [error]);
  return <Soon page="broken" again={() => location.reload()} />;
}
