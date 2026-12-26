import type { Person } from "../src/types.ts";

const person = (shape: Person["shape"], height_cm: number, build: number, muscle: number, curves = 0.5): Person => ({ shape, height_cm, build, muscle, curves, skin: "", hair: "", wear: "" });
/** The five bodies every pose and every card is tried on. */
export const PEOPLE = {
  small_woman: person("woman", 148, 0.35, 0.4), average_woman: person("woman", 160, 0.5, 0.5), average_man: person("man", 173, 0.5, 0.5),
  tall_heavy_man: person("man", 188, 0.95, 0.6), tall_thin_man: person("man", 188, 0.1, 0.35),
} as const;
