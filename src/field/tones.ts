import type { Light } from "./places";

/** The page and ink colours again, for the drawing. A test checks they match the ones in globals.css. */
export const TONES: Record<Light, { page: string; ink: string }> = {
  night: { page: "#090b0e", ink: "#eceee9" },
  day: { page: "#edf0ee", ink: "#14181b" },
};

/** Ember, clay, moon blue and pale light. */
export const ORB: Record<Light, readonly [string, string, string, string]> = {
  night: ["#d9663a", "#e6b68b", "#4f86b8", "#fff3de"],
  day: ["#c4552a", "#e39a5c", "#2f6ea6", "#fff7ea"],
};

/** The same four with the life gone out of them, for danger. */
export const ORB_STILL: Record<Light, readonly [string, string, string, string]> = {
  night: ["#5d646a", "#7b8288", "#4b5258", "#9ba1a5"],
  day: ["#6b737a", "#8a9298", "#5a6269", "#aeb4b8"],
};

export type Rgb = [number, number, number];
export const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as Rgb;
