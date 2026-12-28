import { execFileSync } from "node:child_process";

/** No silence before the first sound, so a count lands on its beat, and small enough for a phone. */
export const tidy = (sound: Buffer) => execFileSync("ffmpeg", ["-v", "error", "-i", "pipe:0", "-af", "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.02,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.08,areverse", "-ac", "1", "-ar", "24000", "-b:a", "56k", "-f", "mp3", "pipe:1"], { input: sound, maxBuffer: 1e8 });
