/**
 * The public preview is this same app with most of its doors closed. `scripts/preview.ts` makes it: it switches this file on,
 * puts every `*.open.ts` in the place of its full version, and takes out what is closed. Here, while we build, every door is open.
 */
export const PREVIEW: boolean = false;
/** Whether someone can talk to the coach. The preview can only once its limits live in a database. */
export const TALK: boolean = true;
/** The movements anyone can learn without setting up first. Each has all its words recorded, in English and Hindi. */
export const OPEN_MOVES = ["squat", "reverse_lunge", "glute_bridge", "push_up", "shoulder_press", "warrior_two", "tree"] as const;
export const openHref = (move: string) => (move === "squat" ? "/try" : `/try/${move}`);
