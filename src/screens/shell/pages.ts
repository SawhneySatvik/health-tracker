import { SWITCHES } from "@/switches";
import { inTurn } from "./turn";

/** Ready for a day without signal once someone has set up: these open, and their files are there. */
export const PAGES = ["/", "/home", "/move", "/move/now", "/week", "/meals", "/plate", "/progress", "/pain", "/calm", "/you", "/account", "/doctor", "/try", "/setup", "/credits", "/features", "/safety", "/privacy", "/about", ...(SWITCHES.meals ? ["/meals/list"] : [])];
/** What the pages read from our server. */
export const DATA = ["/api/cards/en", "/api/cards/hi", "/api/food/en", "/api/food/hi", "/api/food/plates"];
/** The code a page fetches only when it is needed. With no signal that is too late.
 * One after the other, the rules first: side by side, a file of the rules could arrive after the coach that needs it, and then every page that uses the rules broke until it was loaded again. */
export const later = () => inTurn(() => import("@taal/rules"), () => import("@taal/store"), () => import("@/coach/live"), () => import("@/coach/pieces").then((p) => p.pieces()), () => import("@/stage"));
