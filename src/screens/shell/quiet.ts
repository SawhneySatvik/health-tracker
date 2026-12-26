import type { Card } from "@taal/cards";

/** The same movement with no muscle lit, for a page that is not about exercise. With `only`, one moment of it. */
export const quiet = (card: Card, only?: string): Card => ({ ...card, moments: card.moments.filter((m) => !only || m.id === only).map((m) => ({ ...m, muscles: { main: [], help: [] } })) });
