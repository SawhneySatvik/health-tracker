import type { Trace } from "./types.ts";

/**
 * Streamed speech is plain 16-bit sound, one channel, low byte first, with no file header.
 * Safari and Chrome both take it without a decoder: turn the numbers into an AudioBuffer and queue it with Web Audio.
 * Pieces of an MP3 can't be played one by one like that, because its frames lean on each other and don't end where the network does.
 */
export const SPEECH_RATE = 24_000;
export const SOUND = `audio/pcm;rate=${SPEECH_RATE};channels=1`;
export type Spoken = { is: "sound"; bytes: Uint8Array; mime: string; seconds: number } | { is: "end"; trace: Trace };

/** A network piece can end in the middle of a sample. The odd byte waits for the next piece. */
export async function* inSamples(pieces: AsyncIterable<Uint8Array>): AsyncGenerator<Uint8Array> {
  let odd: number | undefined;
  for await (const p of pieces) {
    const all = odd === undefined ? p : Uint8Array.from([odd, ...p]);
    const even = all.length - (all.length % 2);
    odd = even < all.length ? all[even] : undefined;
    if (even) yield all.slice(0, even);
  }
}
