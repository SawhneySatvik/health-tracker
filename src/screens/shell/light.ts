"use client";
import { useSyncExternalStore } from "react";
import type { Light } from "@/field";
import { LIGHT_KEY as KEY } from "./head";

const listeners = new Set<() => void>();
const root = () => document.documentElement;
const chosen = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const now = (): Light => (root().dataset.light === "day" ? "day" : "night");

function set(light: Light) {
  root().dataset.light = light;
  listeners.forEach((tell) => tell());
}

/** Kept on this device. From then on the phone's own setting no longer changes it. */
export function chooseLight(light: Light) {
  try { localStorage.setItem(KEY, light); } catch { /* private window: it lasts until the page closes */ }
  root().dataset.turning = "";
  set(light);
  setTimeout(() => { delete root().dataset.turning; }, 700);
}

/** Night for as long as a page needs it, whatever was chosen. Nothing is kept. Gives back what puts the old light on again, unless the person chose one meanwhile. */
export function borrowNight(): () => void {
  const before = now(), choice = chosen();
  if (before === "day") { root().dataset.turning = ""; set("night"); setTimeout(() => { delete root().dataset.turning; }, 700); }
  return () => { if (before === "day" && chosen() === choice) set("day"); };
}

function subscribe(tell: () => void) {
  const phone = matchMedia("(prefers-color-scheme: light)");
  const follow = () => { if (!chosen()) set(phone.matches ? "day" : "night"); };
  phone.addEventListener("change", follow);
  listeners.add(tell);
  return () => { phone.removeEventListener("change", follow); listeners.delete(tell); };
}

export const useLight = (): Light => useSyncExternalStore(subscribe, now, () => "night");
