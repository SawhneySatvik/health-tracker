import type { Card, Language } from "@taal/cards";

/** A movement's name in the language on screen. */
export const cardName = (card: Card, language?: string) => card.names[(language ?? (typeof document === "undefined" ? "en" : document.documentElement.lang.slice(0, 2))) as Language] ?? card.names.en;
