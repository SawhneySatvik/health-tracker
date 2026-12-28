// What the stage looks like: the places the body stands in, and the colours a person can pick.
import type { Person } from "@taal/body";
import type { Light } from "@/field";

export type V3 = readonly [number, number, number];
export type Ground = "water" | "floor";

/** The light of a place at one time of day. Each colour is added to the next, so they can pass 1. */
export interface Lamps { sun: V3; sunC: V3; skyC: V3; gndC: V3; keyC: V3; fog: V3; /** How much of the sun reaches the body. */ sunny: number }
export interface Place { ground: Ground; /** How much of its own colour the place keeps behind the body. */ keeps: number; night: Lamps; day: Lamps }

export const PLACES = {
  lake: {
    ground: "water", keeps: 0.85,
    night: { sun: [-0.478, 0.149, -0.866], sunC: [0.85, 0.98, 1.12], skyC: [0.13, 0.18, 0.24], gndC: [0.05, 0.08, 0.1], keyC: [0.66, 0.6, 0.54], fog: [0.082, 0.128, 0.16], sunny: 1 },
    day: { sun: [-0.478, 0.148, -0.866], sunC: [1.58, 1.356, 1.124], skyC: [0.38, 0.428, 0.488], gndC: [0.272, 0.278, 0.276], keyC: [0.7, 0.644, 0.564], fog: [0.836, 0.791, 0.754], sunny: 1 },
  },
  gym: {
    ground: "floor", keeps: 0.24,
    night: { sun: [-0.554, 0.501, -0.665], sunC: [0.966, 0.742, 0.661], skyC: [0.326, 0.299, 0.327], gndC: [0.179, 0.13, 0.095], keyC: [0.47, 0.38, 0.302], fog: [0.273, 0.218, 0.18], sunny: 0.85 },
    day: { sun: [-0.315, 0.597, -0.738], sunC: [2.1, 1.86, 1.54], skyC: [0.7, 0.72, 0.77], gndC: [0.258, 0.232, 0.2], keyC: [0.446, 0.41, 0.367], fog: [0.89, 0.909, 0.912], sunny: 0.8 },
  },
} as const satisfies Record<string, Place>;
export type PlaceName = keyof typeof PLACES;
/** Where the films were taken from, and where the stage's camera stands. */
export const EYE = { yaw: 0.98, pitch: 0.05, far: 5.3, mid: 0.95, wide: 30 } as const;

export const still = (place: PlaceName, light: Light) => `/stage/${place}-${light}.avif`;
export const film = (place: PlaceName, light: Light) => `/stage/${place}-${light}.mp4`;

/**
 * The old gym, measured in its own picture, in metres. `along` runs along the back wall, `out` from the wall towards us, and `far` is where the wall stands.
 * The windows: where one begins along the wall, how wide it is, how far to the next, from which height, and how high they go on above the picture. Then the posts and bars between the panes: the first one, and how far to the next.
 */
export const GYM = {
  along: [0.681, 0, -0.732], out: [0.732, 0, 0.681], far: -4.906,
  window: { from: -2.555, wide: 1.78, next: 3.2, low: 1.32, high: 4.75, posts: { first: 0.415, next: 0.46 }, bars: { first: 0.43, next: 0.467 } },
  boards: { side: [-0.92, 0.9], from: -1.26, to: 1.45 },
  lamp: [-1.75, 3.9, -1.9],
} as const;
/** Skin is never one colour: these are its darker and lighter patches. */
export const SKINS: Record<string, readonly [V3, V3]> = {
  light: [[0.62, 0.38, 0.27], [0.92, 0.65, 0.49]],
  wheat: [[0.55, 0.315, 0.21], [0.86, 0.56, 0.395]],
  brown: [[0.49, 0.262, 0.165], [0.8, 0.485, 0.32]],
  dark: [[0.33, 0.168, 0.105], [0.56, 0.32, 0.21]],
  deep: [[0.2, 0.1, 0.064], [0.36, 0.2, 0.135]],
};
export const HAIR: Record<string, V3> = { black: [0.05, 0.036, 0.03], brown: [0.13, 0.075, 0.05], grey: [0.36, 0.35, 0.34] };
/** The cut of the hair and its colour are kept as one word: `short-black`. */
export type Cut = "short" | "bun" | "long";
export const hairOf = (hair: string): { cut: Cut; colour: V3 } => {
  const [cut, colour] = hair.split("-");
  return { cut: cut === "bun" || cut === "long" ? cut : "short", colour: HAIR[colour] ?? HAIR.black };
};
/** What they wear: a top, what is below it, and the thin line between. */
export const WEAR: Record<string, { top: V3; bottom: V3; trim: V3 }> = {
  indigo: { top: [0.2, 0.25, 0.5], bottom: [0.075, 0.09, 0.14], trim: [0.92, 0.8, 0.52] },
  clay: { top: [0.62, 0.25, 0.14], bottom: [0.1, 0.085, 0.09], trim: [0.92, 0.8, 0.6] },
  leaf: { top: [0.16, 0.34, 0.26], bottom: [0.08, 0.1, 0.1], trim: [0.9, 0.84, 0.6] },
  milk: { top: [0.72, 0.69, 0.62], bottom: [0.16, 0.18, 0.24], trim: [0.55, 0.3, 0.16] },
};

export const FIRST: Record<"woman" | "man", Person> = {
  woman: { shape: "woman", height_cm: 162, build: 0.45, muscle: 0.6, curves: 0.5, skin: "brown", hair: "bun-black", wear: "clay" },
  man: { shape: "man", height_cm: 174, build: 0.45, muscle: 0.65, curves: 0.5, skin: "brown", hair: "short-black", wear: "indigo" },
};

/** The packed file saves half a megabyte. An older browser that can't unpack it gets the plain one. */
export const BODY = typeof DecompressionStream === "undefined" ? "/body/person.bin" : "/body/person.bin.gz";
