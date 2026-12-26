"use client";
// The coach's code: its talk, its voice, its ears and its way to our server. Pages don't need it to open, so it comes after them.
const load = () => Promise.all([import("./session"), import("./home"), import("@/voice/mouth"), import("@/voice/ears"), import("./ask")]).then(([a, b, c, d, e]) => ({ ...a, ...b, ...c, ...d, ...e }));
let got: ReturnType<typeof load> | null = null;
/** What didn't come is asked for again the next time. */
export const pieces = () => (got ??= load().catch((e: unknown) => { got = null; throw e; }));
