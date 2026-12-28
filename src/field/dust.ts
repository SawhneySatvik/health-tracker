// The pixels in flight: they carry one picture off and bring the next one in. At rest, a few keep lifting off the edge.
import { SQUARE, type Gpu, type Values } from "./gl";
import { COMMON } from "./noise";

const VERTEX = `${COMMON}
uniform float over,few;       // how much may fly over the words, and how many drift at rest
in vec4 a;out vec4 c;
void main(){
  vec2 o=mix(vec2(S.x*.45,0.),vec2(0.),tall),b=mix(vec2(S.x*.55,S.y),vec2(S.x,S.y*.52),tall),p=o+a.xy*b,q=p;
  float s=solid(p),al=0.,z=0.,far=mix(1.,.55,tall);
  vec3 col=vec3(0.);
  bool flying=k>0.&&k<1.;

  if(flying&&s>.12){
    if(a.w<.5){
      float u=clamp((k-.5*leave(p))/.42,0.,1.);
      if(u>0.&&u<1.&&hasA>.5){z=u;q+=far*(vec2(-1.,-.22)*(180.+620.*a.z)*u*u+curl(p*.0032+vec2(u*.7,0.))*vec2(300.,380.)*u);al=1.-smoothstep(.45,1.,u);col=fromA(p);}
    }else{
      float v=clamp((.5+.5*land(p)-k)/.42,0.,1.);
      if(v>0.&&v<1.&&hasB>.5){z=v;q+=far*(vec2(1.,.16)*(120.+520.*a.z)*v*v+curl(p*.0032+vec2(9.,v*.7))*vec2(300.,380.)*v);al=1.-smoothstep(.45,1.,v);col=fromB(p);}
    }
    al*=smoothstep(.12,.5,s);
  }

  float clear=mix(smoothstep(keep-4.,keep+56.,q.x),smoothstep(keep+4.,keep-22.,q.y),tall);
  if(al>0.)al*=mix(clear,1.,over);

  // the drifters come first in the list, so at rest only they are sent
  if(al==0.&&float(gl_VertexID)<few){
    float life=fract(a.z*43.+t*(.03+.05*fract(a.w*7.))),e=smoothstep(.02,.25,s)*(1.-smoothstep(.6,1.,s));
    q=p+(mix(vec2(-1.,-.16),vec2(-.15,1.),tall)*mix(S.x*.15,S.y*.05,tall)*life+curl(p*.004+t*.03)*70.*life)*e;
    clear=mix(smoothstep(keep+4.,keep+70.,q.x),smoothstep(keep-2.,keep-26.,q.y),tall);
    al=e*smoothstep(0.,.15,life)*(1.-smoothstep(.5,1.,life))*.85*clear;
    float has=k<.5?hasA:hasB;
    al*=has;
    if(al>0.)col=k<.5?fromA(p):fromB(p);
  }

  c=vec4(col*(1.+.35*z),al);
  gl_Position=vec4(q.x/S.x*2.-1.,1.-q.y/S.y*2.,0,al<.01?2.:1.);
  float big=pow(fract(a.z*91.7),14.);
  gl_PointSize=P*(2.+1.3*fract(a.w*13.)+big*9.*sin(3.1416*z));
}`;

/** The same dust every time, so a picture taken twice is the same picture. */
function grains(count: number): Float32Array<ArrayBuffer> {
  let seed = 11;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const all = Array.from({ length: count }, () => [next(), next(), next(), next()]);
  all.sort((a, b) => Number(b[2] < 0.16) - Number(a[2] < 0.16));
  return new Float32Array(all.flat());
}

export function dust(g: Gpu, count: number) {
  const program = g.program(VERTEX, SQUARE), all = g.buffer(grains(count)), drifting = Math.floor(count * 0.08);
  return {
    draw(values: Values, flying: boolean, over: number) {
      program.use({ ...values, over, few: drifting });
      g.draw("points", all, 4, flying ? count : drifting);
    },
  };
}
