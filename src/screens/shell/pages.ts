/** Ready for a day without signal once someone has set up: these open, and their files are there. */
export const PAGES = ["/", "/home", "/move", "/move/now", "/week", "/meals", "/plate", "/progress", "/pain", "/calm", "/you", "/account", "/doctor", "/try", "/setup", "/credits"];
/** What the pages read from our server. */
export const DATA = ["/api/cards/en", "/api/cards/hi", "/api/food/en", "/api/food/hi", "/api/food/plates"];
/** The code a page fetches only when it is needed. With no signal that is too late. */
export const later = () => Promise.allSettled([import("@/coach/live"), import("@/coach/pieces").then((p) => p.pieces()), import("@/stage"), import("@taal/rules"), import("@taal/store")]);
