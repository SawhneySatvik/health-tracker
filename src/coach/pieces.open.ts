"use client";
// The preview has lessons, and no home coach.
const load = () => Promise.all([import("./session"), import("@/voice/mouth"), import("@/voice/ears"), import("./ask")]).then(([a, b, c, d]) => ({ ...a, ...b, ...c, ...d }));
let got: ReturnType<typeof load> | null = null;
/** What didn't come is asked for again the next time. */
export const pieces = () => (got ??= load().catch((e: unknown) => { got = null; throw e; }));
