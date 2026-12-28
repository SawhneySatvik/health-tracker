import { inTurn } from "./turn";
import { OPEN_MOVES } from "./preview";

/** The preview's own pages. Everything they read is already in them. */
export const PAGES = ["/", "/move", ...OPEN_MOVES.map((m) => (m === "squat" ? "/try" : `/try/${m}`)), "/credits"];
export const DATA: string[] = [];
export const later = () => inTurn(() => import("@taal/rules"), () => import("@/coach/live"), () => import("@/coach/pieces").then((p) => p.pieces()), () => import("@/stage"));
