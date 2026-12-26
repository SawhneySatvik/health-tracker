import { Cutter, FRAME, RATE } from "./catchup";

export interface Recorder { /** Hands over what is left, and lets the microphone go. */ stop(): void; /** Lets it go, and forgets the rest. */ close(): void }
export interface RecorderEvents { piece: (samples: Float32Array) => void; /** From 0 to 1. */ level: (loud: number) => void; seconds: (n: number) => void; /** Two minutes are full, or the microphone was taken away. */ ended: () => void }

/** Records up to two minutes and cuts it in the pauses, with the speech finder the lessons use. Must be called from a tap. */
export async function record(on: RecorderEvents): Promise<Recorder | "refused" | "missing" | "lost"> {
  if (!navigator.mediaDevices?.getUserMedia) return "missing";
  let stream: MediaStream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch (e) { return (e as DOMException).name === "NotFoundError" ? "missing" : "refused"; }
  const cutter = new Cutter(on.piece); let over = false, n = 0;
  try {
    const { MicVAD } = await import("@ricky0123/vad-web");
    const finder = await MicVAD.new({
      model: "v5", baseAssetPath: "/vad/", onnxWASMBasePath: "/vad/", startOnLoad: false, processorType: "auto",
      getStream: async () => stream, pauseStream: async () => {}, resumeStream: async () => stream,
      onFrameProcessed: (p, frame) => {
        if (over) return;
        cutter.push(frame, p.isSpeech); let sum = 0; for (const v of frame) sum += v * v; on.level(Math.min(1, Math.sqrt(sum / frame.length) * 7));
        if (++n % Math.round(RATE / FRAME) === 0) on.seconds(Math.floor((n * FRAME) / RATE));
        if (cutter.full) finish(true);
      },
    });
    const close = () => { if (over) return false; over = true; void finder.destroy(); stream.getTracks().forEach((t) => t.stop()); return true; };
    const finish = (tell: boolean) => { if (!close()) return; cutter.end(); if (tell) on.ended(); };
    stream.getAudioTracks()[0].addEventListener("ended", () => finish(true)); await finder.start();
    return { stop: () => finish(false), close: () => void close() };
  } catch { stream.getTracks().forEach((t) => t.stop()); return "lost"; }
}
