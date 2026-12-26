"use client";
import { useSyncExternalStore } from "react";
import type { Light } from "@/field";
import { LIGHT_KEY as KEY } from "./head";

const listeners = new Set<() => void>();
const root = () => document.documentElement;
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

function subscribe(tell: () => void) {
  const phone = matchMedia("(prefers-color-scheme: light)");
  const follow = () => { let chosen = null; try { chosen = localStorage.getItem(KEY); } catch { /* follow the phone */ } if (!chosen) set(phone.matches ? "day" : "night"); };
  phone.addEventListener("change", follow);
  listeners.add(tell);
  return () => { phone.removeEventListener("change", follow); listeners.delete(tell); };
}

export const useLight = (): Light => useSyncExternalStore(subscribe, now, () => "night");
