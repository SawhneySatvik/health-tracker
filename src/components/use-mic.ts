"use client";
import { useCallback, useEffect, useRef, useState } from "react";

const MAX_MS = 27_000;

/** Hold to talk. Gives back one recording, or a plain reason why there is none. */
export function useMic(onClip: (clip: Blob) => void, onProblem: (why: string) => void) {
  const [state, setState] = useState<"idle" | "asking" | "on">("idle");
  const rec = useRef<MediaRecorder | null>(null);
  const held = useRef(false);
  const timer = useRef(0);

  const stop = useCallback(() => {
    held.current = false;
    clearTimeout(timer.current);
    if (rec.current?.state === "recording") rec.current.stop();
  }, []);

  const start = useCallback(async () => {
    if (held.current || rec.current) return;
    if (!navigator.mediaDevices || typeof MediaRecorder === "undefined") return onProblem("This browser cannot record. Type instead.");
    held.current = true;
    setState("asking");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      held.current = false;
      setState("idle");
      return onProblem("The microphone is blocked. Allow it in your browser, or type instead.");
    }
    const end = () => { stream.getTracks().forEach((t) => t.stop()); rec.current = null; setState("idle"); };
    if (!held.current) { end(); return onProblem("Hold the button while you speak."); }
    const type = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t));
    const r = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32_000 } : undefined);
    const parts: Blob[] = [];
    const began = Date.now();
    r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    r.onstop = () => {
      end();
      if (Date.now() - began < 500) return onProblem("That was too short. Hold the button while you speak.");
      onClip(new Blob(parts, { type: r.mimeType }));
    };
    rec.current = r;
    r.start();
    setState("on");
    timer.current = window.setTimeout(stop, MAX_MS);
  }, [onClip, onProblem, stop]);

  useEffect(() => stop, [stop]);
  return { state, start, stop };
}
