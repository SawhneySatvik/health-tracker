// The few WebGL calls everything here shares. Whatever is made is remembered, so it can all be freed at once.

export type Value = number | readonly number[];
export type Values = Record<string, Value>;

export interface Program { use(values: Values): void }

export interface Gpu {
  gl: WebGL2RenderingContext;
  program(vertex: string, fragment: string): Program;
  buffer(data?: Float32Array<ArrayBuffer>): WebGLBuffer;
  /** Draws points or triangles from a buffer with `size` numbers for each corner. */
  draw(kind: "points" | "triangles", buffer: WebGLBuffer, size: number, count: number): void;
  texture(): WebGLTexture;
  drop(texture: WebGLTexture): void;
  free(): void;
}

export function gpu(gl: WebGL2RenderingContext): Gpu {
  const programs = new Set<WebGLProgram>(), buffers = new Set<WebGLBuffer>(), textures = new Set<WebGLTexture>();

  function shader(kind: number, source: string): WebGLShader {
    const s = gl.createShader(kind);
    if (!s) throw new Error("No shader");
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) ?? "A shader didn't compile");
    return s;
  }

  function program(vertex: string, fragment: string): Program {
    const p = gl.createProgram();
    for (const s of [shader(gl.VERTEX_SHADER, vertex), shader(gl.FRAGMENT_SHADER, fragment)]) { gl.attachShader(p, s); gl.deleteShader(s); }
    gl.bindAttribLocation(p, 0, "a");
    gl.linkProgram(p);
    programs.add(p);
    const places = new Map<string, WebGLUniformLocation>(), whole = new Set<string>();
    for (let i = 0; i < (gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) ?? 0); i++) {
      const u = gl.getActiveUniform(p, i), at = u && gl.getUniformLocation(p, u.name);
      if (u && at) { places.set(u.name, at); if (u.type === gl.SAMPLER_2D) whole.add(u.name); }
    }
    return {
      use(values) {
        gl.useProgram(p);
        for (const [name, at] of places) {
          const v = values[name];
          if (v === undefined) continue;
          if (typeof v === "number") { if (whole.has(name)) gl.uniform1i(at, v); else gl.uniform1f(at, v); }
          else if (v.length === 2) gl.uniform2f(at, v[0], v[1]);
          else if (v.length === 3) gl.uniform3f(at, v[0], v[1], v[2]);
          else gl.uniform4f(at, v[0], v[1], v[2], v[3]);
        }
      },
    };
  }

  function buffer(data?: Float32Array<ArrayBuffer>): WebGLBuffer {
    const b = gl.createBuffer();
    buffers.add(b);
    if (data) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); }
    return b;
  }

  function texture(): WebGLTexture {
    const t = gl.createTexture();
    textures.add(t);
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
    return t;
  }

  return {
    gl, program, buffer, texture,
    draw(kind, b, size, count) {
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, size, gl.FLOAT, false, 0, 0);
      gl.drawArrays(kind === "points" ? gl.POINTS : gl.TRIANGLES, 0, count);
    },
    drop(t) { gl.deleteTexture(t); textures.delete(t); },
    free() {
      programs.forEach((p) => gl.deleteProgram(p));
      buffers.forEach((b) => gl.deleteBuffer(b));
      textures.forEach((t) => gl.deleteTexture(t));
      programs.clear(); buffers.clear(); textures.clear();
    },
  };
}

/** One triangle that covers the whole screen. */
export const COVER = new Float32Array([-1, -1, 3, -1, -1, 3]);

/** Soft-edged points are never wanted here: every point is a square of one colour. */
export const SQUARE = `#version 300 es
precision highp float;in vec4 c;out vec4 o;void main(){o=vec4(c.rgb*c.a,c.a);}`;
