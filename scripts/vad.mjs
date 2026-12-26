// Puts the speech finder where the browser can fetch it from us. The files come with their packages and stay out of git.
import { copyFileSync, mkdirSync, statSync } from "node:fs";

const vad = "node_modules/@ricky0123/vad-web/dist/", onnx = "node_modules/onnxruntime-web/dist/", to = "public/vad/";
mkdirSync(to, { recursive: true });
for (const [from, f] of [[vad, "silero_vad_v5.onnx"], [vad, "vad.worklet.bundle.min.js"], [onnx, "ort-wasm-simd-threaded.wasm"], [onnx, "ort-wasm-simd-threaded.mjs"]]) {
  copyFileSync(from + f, to + f);
  if (!statSync(to + f).size) throw new Error(`${f} is empty`);
}
