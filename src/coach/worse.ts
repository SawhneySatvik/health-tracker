import { SIGNS, type Sign } from "@taal/rules";

/** Whether a sign may take the place of the help that is on the screen. Only something worse may. It stands alone, so that the sample on the home page can go by it without loading the coach. */
export const worse = (sign: Sign, now: Sign | null) => now === null || SIGNS.indexOf(sign) < SIGNS.indexOf(now);
