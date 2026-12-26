import type { Card, Language } from "@taal/cards";
import { shownNow } from "./languages";

/** A movement's name in the language on screen. */
export const cardName = (card: Card, language?: string) => card.names[(language ?? shownNow()) as Language] ?? card.names.en;
