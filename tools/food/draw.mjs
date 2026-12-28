// Draws the food on the plate: a see-through picture for each dish, and the empty plate, by day and by night, into public/food.
//   node tools/food/draw.mjs                       all of them
//   node tools/food/draw.mjs roti idli             only these
//   node tools/food/draw.mjs --quick --to=/tmp/x   coarse, as png, to look at while drawing
// It needs a browser with a graphics card. Nothing is fetched: the shapes are in draw/dishes.mjs and the light is in draw/light.mjs.
import { mkdir, realpath, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { openBrowser } from "../../tests/pictures.browser.mjs";
import { KINDS, OWN, TABLE } from "./draw/dishes.mjs";
import { HELP, SHOW, TRACE, VERTEX } from "./draw/light.mjs";

const root = new URL("../../", import.meta.url).pathname, sharp = createRequire(await realpath(join(root, "node_modules/next/package.json")))("sharp");
const flags = process.argv.slice(2).filter((a) => a.startsWith("--")), wanted = process.argv.slice(2).filter((a) => !a.startsWith("--")), quick = flags.includes("--quick"), to = flags.find((a) => a.startsWith("--to="))?.slice(5) ?? join(root, "public/food");
const all = { ...OWN, ...KINDS, ...TABLE }, names = wanted.length ? wanted : Object.keys(all), KB = 15, SIZE = 400, BIG = { plate: [1000, 60], cloth: [960, 60] };
const bake = (body, day) => `${HELP}#define TABLE_ ${day ? "C(.80,.77,.70)" : "C(.115,.115,.135)"}
uniform vec2 size;layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;
void main(){vec2 p=gl_FragCoord.xy/size*2.-1.;S s=S(0.,vec3(0),.8,0.,0.,0.);${body}
if(s.m<.5)s.c=${day ? "C(.74,.56,.32)*.6" : "C(.74,.56,.32)*.5"};o0=vec4(s.h,s.rough,s.in_,s.m);o1=vec4(max(s.c,0.),s.metal);}`;

/** Runs in the page. */
async function draw({ vertex, bakeCode, traceCode, showCode, size, turns, day, whole }) {
  const canvas = document.createElement("canvas"); canvas.width = canvas.height = size;
  const gl = canvas.getContext("webgl2", { preserveDrawingBuffer: true, premultipliedAlpha: true, alpha: true });
  if (!gl?.getExtension("EXT_color_buffer_float")) throw new Error("no graphics card for this"); gl.getExtension("OES_texture_float_linear");
  const program = (fragment) => {
    const p = gl.createProgram(); for (const [kind, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) { const s = gl.createShader(kind); gl.shaderSource(s, code); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { const log = gl.getShaderInfoLog(s), line = Number(/0:(\d+)/.exec(log)?.[1]); throw new Error(`${log}\n${code.split("\n").slice(line - 2, line + 1).join("\n").slice(0, 1200)}`); } gl.attachShader(p, s); }
    gl.bindAttribLocation(p, 0, "a"); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p;
  };
  const set = (p, values) => { gl.useProgram(p); let unit = 0; for (const [k, v] of Object.entries(values)) { const at = gl.getUniformLocation(p, k); if (v instanceof WebGLTexture) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(at, unit++); } else if (Array.isArray(v)) gl.uniform2fv(at, v); else gl.uniform1f(at, v); } };
  const texture = (n) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, n, n); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  const target = (...t) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); t.forEach((x, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, x, 0)); gl.drawBuffers(t.map((_, i) => gl.COLOR_ATTACHMENT0 + i)); return f; };
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const big = size * (whole ? 1 : 2), H = texture(big), K = texture(big), dish = target(H, K), sums = [texture(size), texture(size)], turnsTo = sums.map((t) => target(t)), S = [size, size];
  gl.bindFramebuffer(gl.FRAMEBUFFER, dish); gl.viewport(0, 0, big, big); set(program(bakeCode), { size: [big, big] }); gl.drawArrays(gl.TRIANGLES, 0, 3);
  const heights = new Float32Array(big * big * 4); gl.readPixels(0, 0, big, big, gl.RGBA, gl.FLOAT, heights); let top = 0; for (let i = 0; i < heights.length; i += 4) top = Math.max(top, heights[i]);
  const trace = program(traceCode); gl.viewport(0, 0, size, size);
  for (let i = 0; i < turns; i++) { gl.bindFramebuffer(gl.FRAMEBUFFER, turnsTo[i % 2]); set(trace, { H, K, was: sums[(i + 1) % 2], size: S, turn: i + 1, day: day ? 1 : 0, top: top + 0.01, whole: whole ? 1 : 0 }); gl.drawArrays(gl.TRIANGLES, 0, 3); if (i % 8 === 7) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, new Float32Array(4)); }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); set(program(showCode), { was: sums[(turns - 1) % 2], size: S, turn: turns, day: day ? 1 : 0, whole: whole ? 1 : 0 }); gl.drawArrays(gl.TRIANGLES, 0, 3);
  const picture = canvas.toDataURL("image/png"); gl.getExtension("WEBGL_lose_context").loseContext(); return { picture, top };
}

/** The best picture that fits. */
async function small(png, side, kb) {
  let low = 20, high = 78, best = null;
  while (low <= high) { const quality = (low + high) >> 1, made = await sharp(png).resize(side, side).avif({ quality, effort: 6 }).toBuffer(); if (made.length <= kb * 1024) { best = made; low = quality + 1; } else high = quality - 1; }
  if (!best) throw new Error("can't be made small enough"); return best;
}

await mkdir(to, { recursive: true });
const browser = await openBrowser(), page = await (await browser.newContext()).newPage(); await page.goto("about:blank");
for (const name of names) {
  if (!all[name]) throw new Error(`no drawing called ${name}`);
  const whole = name === "cloth", [side, kb] = BIG[name] ?? [SIZE, KB];
  for (const light of ["day", "night"]) {
    const { picture, top } = await page.evaluate(draw, { vertex: VERTEX, bakeCode: bake(all[name], light === "day"), traceCode: TRACE, showCode: SHOW, size: quick ? side : side * (name in BIG ? 1.5 : 2), turns: quick ? 24 : 120, day: light === "day", whole });
    const png = Buffer.from(picture.split(",")[1], "base64");
    if (quick) await writeFile(join(to, `${name}-${light}.png`), png); else await writeFile(join(to, `${name}-${light}.avif`), await small(png, side, kb));
    if (light === "day") console.log(name, "high", top.toFixed(2));
  }
}
await browser.close();
