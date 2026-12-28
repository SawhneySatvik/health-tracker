// The places the calm pages show. Each is a still first, then a film of a few seconds that loops.

import { HALL, NO_AIR, TABLE, TEMPLE, WATER, type AirOf } from "./air";

export type Light = "night" | "day";

/**
 * `focus` is where the person is in the picture: across, down, how far they reach, and how much
 * colour the place around them keeps. The person always keeps theirs.
 */
interface Place { focus: readonly [number, number, number, number]; film: boolean; /** Its mist, sun or flame: see `air.ts`. */ air: AirOf }

export const PLACES = {
  /** A squat at the edge of a lotus lake. */
  lake: { focus: [0.38, 0.46, 0.36, 0.85], film: true, air: [WATER, 0.45, 0.67, 0.13] },
  /** A squat on the boards of an old gym. */
  gym: { focus: [0.5, 0.52, 0.27, 0.2], film: true, air: [HALL, 0.62, 0.3, -0.15] },
  /** A squat in the same gym, stopped halfway by a question: the body turns to the front and shows the knee. Filmed from the app's own body. */
  turn: { focus: [0.57, 0.55, 0.42, 0.5], film: true, air: [HALL, 0.52, 0.3, -0.15] },
  /** A thali from above. */
  thali: { focus: [0.55, 0.52, 0.34, 0.42], film: false, air: [TABLE, 0, 0.22, 0.12] },
  /** Kneeling by the water, breathing. */
  bank: { focus: [0.5, 0.5, 0.4, 0.8], film: true, air: [WATER, 0.46, 0.5, -0.1] },
  /** Standing among the reeds, close. */
  reeds: { focus: [0.5, 0.5, 0.46, 0.7], film: true, air: [WATER, 0.47, 0.5, 0.3] },
  /** Kneeling in a temple court. */
  temple: { focus: [0.45, 0.56, 0.34, 0.35], film: true, air: [TEMPLE, 0.6, 0.18, -0.12] },
} as const satisfies Record<string, Place>;

/** The places that come from files. */
export type Filmed = keyof typeof PLACES;
export const FILMED = Object.keys(PLACES) as Filmed[];
/** The places that are only a still. */
const STILLS = {
  /** The lake and the gym with nobody there: the pictures the live body will stand in, for a page that is still waiting for the body. So no film is fetched for nothing, and nobody else is there first. */
  shore: { at: "/stage/lake", focus: [0.5, 0.5, 0.42, 0.85] },
  hall: { at: "/stage/gym", focus: [0.57, 0.5, 0.42, 0.5] },
  /** The coach at the bottom of a reverse lunge, seen from the side, with the back leg lit. Taken from the app's own body by `make-lunge.mjs`, for whoever has no live body. */
  lunge: { at: "/places/lunge", focus: [0.56, 0.56, 0.42, 0.5] },
} as const satisfies Record<string, { at: string; focus: Place["focus"] }>;
export type Drawn = Filmed | keyof typeof STILLS;
/** `live` is whatever `Field.live` was given: the 3D body, drawn as it moves. `was` is the last picture of it, while it changes into something else. */
export type PlaceId = Drawn | "live" | "was";

const only = (place: Drawn): place is keyof typeof STILLS => place in STILLS;
export const placeOf = (place: Drawn): Place => (only(place) ? { focus: STILLS[place].focus, film: false, air: NO_AIR } : PLACES[place]);
export const still = (place: Drawn, light: Light) => (only(place) ? `${STILLS[place].at}-${light}.avif` : `/places/${place}-${light}.avif`);
export const film = (place: Drawn, light: Light) => (placeOf(place).film ? `/places/${place}-${light}.mp4` : null);
