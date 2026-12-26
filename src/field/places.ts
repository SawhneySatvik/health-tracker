// The places the calm pages show. Each is a still first, then a film of a few seconds that loops.

export type Light = "night" | "day";

/**
 * `focus` is where the person is in the picture: across, down, how far they reach, and how much
 * colour the place around them keeps. The person always keeps theirs.
 */
interface Place { focus: readonly [number, number, number, number]; film: boolean }

export const PLACES = {
  /** A squat at the edge of a lotus lake. */
  lake: { focus: [0.38, 0.46, 0.36, 0.85], film: true },
  /** A squat on the boards of an old gym. */
  gym: { focus: [0.5, 0.52, 0.27, 0.2], film: true },
  /** A thali from above. */
  thali: { focus: [0.55, 0.52, 0.34, 0.42], film: false },
  /** Kneeling by the water, breathing. */
  bank: { focus: [0.5, 0.5, 0.4, 0.8], film: true },
  /** Standing among the reeds, close. */
  reeds: { focus: [0.5, 0.5, 0.46, 0.7], film: true },
  /** Kneeling in a temple court. */
  temple: { focus: [0.45, 0.56, 0.34, 0.35], film: true },
} as const satisfies Record<string, Place>;

/** The places that come from files. */
export type Filmed = keyof typeof PLACES;
export const FILMED = Object.keys(PLACES) as Filmed[];
/** `live` is whatever `Field.live` was given: the 3D body, drawn as it moves. `was` is the last picture of it, while it changes into something else. */
export type PlaceId = Filmed | "live" | "was";

export const still = (place: Filmed, light: Light) => `/places/${place}-${light}.avif`;
export const film = (place: Filmed, light: Light) => (PLACES[place].film ? `/places/${place}-${light}.mp4` : null);
