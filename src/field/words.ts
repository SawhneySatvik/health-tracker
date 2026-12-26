// A headline made of pixels: it blows away as one scene goes and gathers out of the picture as the next one comes.
import { SQUARE, type Gpu, type Values } from "./gl";
import { COMMON } from "./noise";
import type { Pixels } from "./read";

const VERTEX = `${COMMON}
uniform float arriving;
in vec4 a;out vec4 c;
void main(){
  vec2 q=a.xy;float al=1.;vec3 col=ink;
  float order=.62*clamp(a.x/(S.x*mix(.5,1.,tall)),0.,1.)+.38*a.z;
  if(arriving<.5){
    float u=clamp((k-.26*order)/.34,0.,1.);
    q+=mix(1.,.5,tall)*(vec2(-.7,-.5)*(60.+320.*a.w)*u*u+curl(a.xy*.006+vec2(u,0.))*230.*u);
    al=1.-smoothstep(.25,1.,u);
  }else{
    float v=clamp((k-(.40+.22*order))/.34,0.,1.),e=1.-pow(1.-v,3.);
    vec2 from=mix(vec2(S.x*(.46+.42*a.z),S.y*(.12+.76*a.w)),vec2(S.x*a.z,S.y*(.08+.36*a.w)),tall);
    q=mix(from,a.xy,e)+curl(a.xy*.0045+vec2(0.,v*.8))*260.*mix(1.,.45,tall)*(1.-e)*e*2.;
    al=smoothstep(0.,.18,v);
    col=mix(hasB>.5?fromB(from)*1.5:ink,ink,smoothstep(.55,1.,e));
  }
  c=vec4(col,al);
  gl_Position=vec4(q.x/S.x*2.-1.,1.-q.y/S.y*2.,0,al<.01?2.:1.);
  gl_PointSize=P*mix(1.75,1.5,tall);
}`;

export function words(g: Gpu) {
  const program = g.program(VERTEX, SQUARE);
  const sides = [{ buffer: g.buffer(), count: 0, has: null as Pixels | null }, { buffer: g.buffer(), count: 0, has: null as Pixels | null }];
  return {
    set(leaving: Pixels | null, arriving: Pixels | null) {
      [leaving, arriving].forEach((px, i) => {
        const side = sides[i];
        if (side.has === px) return;
        side.has = px;
        side.count = px ? px.length / 4 : 0;
        if (px) { g.gl.bindBuffer(g.gl.ARRAY_BUFFER, side.buffer); g.gl.bufferData(g.gl.ARRAY_BUFFER, px, g.gl.DYNAMIC_DRAW); }
      });
    },
    draw(values: Values) {
      sides.forEach((side, arriving) => {
        if (!side.count) return;
        program.use({ ...values, arriving });
        g.draw("points", side.buffer, 4, side.count);
      });
    },
  };
}
