/** One after the other. What fails is left out, and the rest still comes. */
export async function inTurn(...gets: (() => Promise<unknown>)[]) { for (const get of gets) await get().catch(() => {}); }
