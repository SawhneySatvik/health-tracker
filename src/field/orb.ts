// The coach: a sphere of light made of 4 px squares, the light that runs round its panel as it comes and goes,
// the words that gather into it, and the pixels it sends to the body when it shows something.
import { COVER, SQUARE, type Gpu } from "./gl";
import { ORB, ORB_STILL, rgb, type Rgb } from "./tones";
import type { Light } from "./places";
import type { Pixels } from "./read";

const COMMON = `#version 300 es
precision highp float;
uniform vec2 S,O;             // the page, and the middle of the orb
uniform vec4 R,T;             // the panel, and where pixels are sent when it shows something
uniform float t,P,here,rad,loud,spin,ring,think,show,glow,day,full;
uniform vec3 c0,c1,c2,c3,ink;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 e=vec2(0,1);
  return mix(mix(mix(h3(i),h3(i+e.yxx),f.x),mix(h3(i+e.xyx),h3(i+e.yyx),f.x),f.y),mix(mix(h3(i+e.xxy),h3(i+e.yxy),f.x),mix(h3(i+e.xyy),h3(i+e.yyy),f.x),f.y),f.z);}
float bayer(vec2 p){vec2 q=mod(p,4.);float b=0.,s=.5;for(int i=0;i<2;i++){vec2 m=mod(q,2.);b+=s*(m.x<1.?(m.y<1.?0.:.75):(m.y<1.?.5:.25));q=floor(q/2.);s*=.25;}return b*1.25+.04;}
vec3 tint(float x){x=fract(x)*4.;return x<1.?mix(c0,c1,x):x<2.?mix(c1,c2,x-1.):x<3.?mix(c2,c3,x-2.):mix(c3,c0,x-3.);}
`;

const COVERING = `#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0,1);}`;

const LIGHT = `${COMMON}
out vec4 o;
float box(vec2 p){vec2 q=abs(p-(R.xy+R.zw*.5))-R.zw*.5+14.;return length(max(q,0.))+min(max(q.x,q.y),0.)-14.;}
void main(){
  vec2 p=vec2(gl_FragCoord.x,S.y*P-gl_FragCoord.y)/P;float g=4.;
  vec2 c=floor(p/g),m=(c+.5)*g,f=abs(fract(p/g)-.5);
  float by=bayer(c),lum=0.;vec3 col=vec3(0.);
  // most of the screen is far from both the orb and the edge, and needs no work
  if(box(m)<-110.&&length(p-O)>4.6*max(rad,1.)){o=vec4(0.);return;}

  // the sphere, and the rings that move in when it listens and out when it speaks
  vec2 q=(m-O)/max(rad,1.);
  float an=atan(q.y,q.x),d=length(q),wob=1.+(.035+.16*loud)*(n3(vec3(cos(an)*1.6,sin(an)*1.6,t*1.3))-.5)*2.+.02*sin(t*1.4);
  d/=wob;
  if(rad>2.){
    if(d<1.){
      float z=sqrt(1.-d*d);vec3 n=vec3(q/wob,z);float s=sin(spin),k=cos(spin);
      n=vec3(k*n.x+s*n.z,n.y,-s*n.x+k*n.z);
      vec3 w=mat3(.36,.48,-.80,-.80,.60,0.,.48,.64,.60)*n*1.7+vec3(3.37,t*.16+5.61,7.43);
      float f1=n3(w+2.4*n3(w*1.3+t*.12)),f2=n3(w*2.6-vec3(t*.3,0.,f1*3.));
      float band=.5+.5*sin(9.*f1+4.*f2+t*.9),rim=pow(1.-z,2.2),core=exp(-dot(q-vec2(-.28,-.34),q-vec2(-.28,-.34))*3.2);
      lum=.03+.74*band*band*(.35+.65*z)+.85*rim+.60*core+.35*loud*z;
      lum=mix(lum,.25+.75*step(.5,fract(an*1.273+t*1.1+f1)),think*.35);
      col=mix(tint(f1*1.7+n.x*.12+t*.05),c3,clamp(core*.7+rim*.30,0.,.8))*mix(.62,1.12,clamp(lum,0.,1.));
    }else{
      float fall=exp(-(d-1.)*(3.4-1.4*loud)),wave=.5+.5*sin(d*11.-ring*t*7.);
      lum=fall*(.46+.30*loud)*mix(1.,.35+.95*wave,min(1.,abs(ring)))*smoothstep(3.2,1.6,d)*glow;
      col=tint(an*.159+t*.06+d*.12);
    }
  }
  lum*=smoothstep(.45,.9,here)*mix(1.,1.3,day);

  // light round the panel's edge, running out from below the orb and meeting at the top
  float e=box(m),pa=abs(atan(m.x-(R.x+R.z*.5),(m.y-(R.y+R.w*.5))*R.z/R.w))/3.14159;
  float go=smoothstep(.02,.78,here)*1.25,head=exp(-pow((pa-go)*7.,2.))*(1.-smoothstep(.75,1.,here)),lit=smoothstep(go,go-.10,pa);
  float deep=mix(6.,15.,.35+loud)*full+22.*head,edge=(e<0.?exp(e/deep):exp(-e/5.))*step(e,34.);
  float flow=.55+.45*n3(vec3(pa*5.+t*.5,e*.02,t*.35)),el=edge*(lit*(.50+.55*loud)*flow+1.5*head)*glow;
  if(el>lum){lum=el;col=mix(tint(pa*.9-t*.10),c3,clamp(head*.6,0.,.7));}

  float on=step(by,lum)*step(.075,lum)*step(max(f.x,f.y),mix(.24,.43,smoothstep(.10,.55,lum))),al=on*clamp(.35+lum*.9,0.,1.);
  col=mix(col,col*.92,day);
  o=vec4(col*al,al);

  // a soft bloom behind the squares, so it glows and does not only sparkle
  float dd=length(p-O)/max(rad,1.),bl=rad>2.?exp(-dd*1.15)*.34*smoothstep(.4,.95,here)*(1.+loud):0.,be=box(p);
  bl=max(bl,(be<0.?exp(be/(22.*full)):exp(-be/12.))*.20*(lit*(.6+loud)+2.*head)*step(be,60.));
  bl*=mix(1.,.65,day)*glow;
  o+=vec4(tint(pa*.5+t*.04)*bl,bl)*(1.-o.a);
}`;

const GATHER = `${COMMON}
in vec4 a;out vec4 c;
void main(){
  float late=.45*a.z,u=clamp((here-late)/.5,0.,1.),e=u*u*(3.-2.*u),an=a.w*6.283,rr=rad*sqrt(fract(a.z*17.3))*.96;
  vec2 to=O+vec2(cos(an),sin(an))*rr,v=to-a.xy,q=mix(a.xy,to,e);
  float tw=sin(3.1416*e);
  q+=vec2(-v.y,v.x)*.42*tw*(a.w-.18)+vec2(n3(vec3(a.xy*.01,here*2.))-.5,n3(vec3(a.yx*.01,here*2.+7.))-.5)*150.*tw;
  float al=(u<=0.?1.:1.-smoothstep(.86,1.,u))*step(.001,here)*(1.-step(.999,here));
  c=vec4(mix(ink,tint(a.w+t*.1),smoothstep(0.,.45,e)),al);
  gl_Position=vec4(q.x/S.x*2.-1.,1.-q.y/S.y*2.,0,al<.01?2.:1.);
  gl_PointSize=P*(1.75+2.4*tw*fract(a.w*9.));
}`;

const SEND = `${COMMON}
in vec4 a;out vec4 c;
void main(){
  float u=fract(a.z+t*(.22+.20*a.w)),e=u*u*(3.-2.*u),an=a.x*6.283;
  vec2 from=O+vec2(cos(an),sin(an))*rad*(.72+.3*a.y),to=T.xy+T.zw*(vec2(a.w,fract(a.x*31.7))-.5)*sqrt(a.y),v=to-from;
  vec2 q=mix(from,to,e)+vec2(-v.y,v.x)*(a.y-.5)*.34*sin(3.1416*e)+(vec2(n3(vec3(a.xy*9.,t*.4)),n3(vec3(a.yx*9.,t*.4+4.)))-.5)*46.*sin(3.1416*u);
  float al=show*smoothstep(0.,.12,u)*(1.-smoothstep(.78,1.,u));
  c=vec4(tint(a.x+t*.06),al*.95);
  gl_Position=vec4(q.x/S.x*2.-1.,1.-q.y/S.y*2.,0,al<.01?2.:1.);
  gl_PointSize=P*(2.+2.*step(.8,a.y));
}`;

export interface Box { x: number; y: number; w: number; h: number }
export interface Spot { x: number; y: number; r: number }
/** What the orb is doing. Coming and going is separate: see `show`. */
export type Mood = "still" | "listening" | "thinking" | "speaking" | "showing" | "danger";

/** `deep` is how far in the light round the edge reaches: 1 is about a finger's width. */
interface Places { panel: () => Box & { deep?: number }; spot: () => Spot; body?: () => Box | null }

export interface Orb {
  /** Where to draw. Asked every frame, so the page may move. With null it stays where it last was, to finish leaving. */
  place(at: Places | null): void;
  /** The pixels of the words it is made from. */
  gather(pixels: Pixels): void;
  /** Comes in 1.7 s and leaves in 1.25 s. Resolves when it is all the way there or gone. */
  show(on: boolean): Promise<void>;
  mood(mood: Mood): void;
  /** How loud the voice is, 0 to 1, asked every frame. Without one, it moves by itself while it listens and speaks. */
  level(get: (() => number) | null): void;
  /** 0 away, 1 here. */
  readonly here: number;
  onMove(tell: (here: number) => void): () => void;
}

const IN = 1.7, OUT = 1.25, SENT = 1400;
const MOODS: Record<Mood, { ring: number; think: number; spin: number }> = {
  still: { ring: 0, think: 0, spin: 0.5 },
  listening: { ring: -1, think: 0, spin: 0.5 },
  thinking: { ring: 0, think: 1, spin: 3.4 },
  speaking: { ring: 1, think: 0, spin: 0.9 },
  showing: { ring: 0.6, think: 0, spin: 1.6 },
  danger: { ring: 0, think: 0, spin: 0 },
};

const toward = (from: number, to: number, by: number) => from + (to - from) * Math.min(1, by);

/** The orb's own state, which outlives a lost drawing context. */
export function orbState(light: Light) {
  const none = { x: 0, y: 0, w: 0, h: 0 };
  let places: Places | null = null, last: { box: Box & { deep?: number }; at: Spot; to: Box | null } = { box: none, at: { x: 0, y: 0, r: 0 }, to: null };
  let here = 0, goal = 0, mood: Mood = "still", get: (() => number) | null = null, time = 0;
  let ring = 0, think = 0, rate = 0.5, spin = 0, loud = 0, sending = 0, glow = 1;
  let colours = ORB[light].map(rgb), pixels: Pixels | null = null, fresh = false;
  const listeners = new Set<(n: number) => void>(), waiting = new Set<() => void>();
  const settle = () => { waiting.forEach((done) => done()); waiting.clear(); };

  const orb: Orb = {
    place(at) { places = at; },
    gather(px) { pixels = px; fresh = true; },
    show(on) {
      settle();
      goal = on ? 1 : 0;
      return here === goal ? Promise.resolve() : new Promise((done) => waiting.add(done));
    },
    mood(m) { mood = m; },
    level(g) { get = g; },
    get here() { return here; },
    onMove(tell) { listeners.add(tell); return () => { listeners.delete(tell); }; },
  };

  /** In talk without a real voice, something that rises and falls like one. */
  const pretend = () => (mood === "speaking" || mood === "listening" ? 0.5 + 0.5 * Math.sin(time * 9.1) * Math.sin(time * 5.3 + 1) * Math.sin(time * 2.1) : 0) * (mood === "listening" ? 0.55 : 1);

  function step(dt: number, now: Light, calm: boolean) {
    const want = MOODS[mood], k = dt * 5, danger = mood === "danger";
    if (here !== goal) {
      here = calm ? goal : goal ? Math.min(1, here + dt / IN) : Math.max(0, here - dt / OUT);
      listeners.forEach((tell) => tell(here));
      if (here === goal) settle();
    }
    if (!danger) time += dt;
    ring = toward(ring, want.ring, k); think = toward(think, want.think, k); rate = toward(rate, want.spin, k);
    spin += dt * rate;
    loud = toward(loud, danger ? 0 : Math.min(1, Math.max(0, get ? get() : pretend())), dt * 12);
    sending = toward(sending, mood === "showing" ? 1 : 0, dt * 4);
    glow = toward(glow, danger ? 0 : 1, calm ? 1 : dt * 4);
    const to = (danger ? ORB_STILL : ORB)[now].map(rgb);
    colours = colours.map((c, i) => c.map((v, j) => toward(v, to[i][j], calm ? 1 : dt * 4)) as Rgb);
  }

  return {
    orb, step,
    get busy() { return here !== goal || here > 0; },
    get colours() { return colours; },
    look() {
      if (places) last = { box: places.panel(), at: places.spot(), to: places.body?.() ?? null };
      const { box, at, to } = last, pop = Math.max(0, (here - 0.42) / 0.58);
      const size = pop <= 0 ? 0 : 1 + 1.9 * (pop - 1) ** 3 + 0.9 * (pop - 1) ** 2;
      return { box, at, body: to, rad: Math.max(0, at.r * size), here, ring, think, spin, loud, sending, glow, time };
    },
    /** The gathering words, once each time they change, or again after a lost context. */
    take(again: boolean) { const px = fresh || again ? pixels : null; fresh = false; return px; },
  };
}
export type OrbState = ReturnType<typeof orbState>;

/** Draws the orb over whatever is already on the canvas. */
export function orbLayer(g: Gpu, state: OrbState) {
  const { gl } = g, light = g.program(COVERING, LIGHT), gather = g.program(GATHER, SQUARE), send = g.program(SEND, SQUARE);
  const cover = g.buffer(COVER), motes = g.buffer(), sent = g.buffer(Float32Array.from({ length: SENT * 4 }, () => Math.random()));
  let count = 0, first = true;

  return {
    draw(page: { w: number; h: number; ratio: number; light: Light; ink: Rgb }) {
      const px = state.take(first);
      first = false;
      if (px) { count = px.length / 4; gl.bindBuffer(gl.ARRAY_BUFFER, motes); gl.bufferData(gl.ARRAY_BUFFER, px, gl.DYNAMIC_DRAW); }
      const s = state.look();
      if (s.here <= 0) return;
      const { box, at, body } = s, [c0, c1, c2, c3] = state.colours, P = page.ratio;
      const values = {
        S: [page.w, page.h], O: [at.x, at.y], R: [box.x, box.y, box.w, box.h], T: body ? [body.x + body.w / 2, body.y + body.h / 2, body.w, body.h] : [at.x, at.y, 0, 0],
        t: s.time, P, here: s.here, rad: s.rad, loud: s.loud, spin: s.spin, ring: s.ring, think: s.think, show: s.sending, glow: s.glow,
        day: page.light === "day" ? 1 : 0, full: box.deep ?? 1, c0, c1, c2, c3, ink: page.ink,
      };
      const reach = 70;
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(Math.max(0, (box.x - reach) * P), Math.max(0, (page.h - box.y - box.h - reach) * P), (box.w + 2 * reach) * P, (box.h + 2 * reach) * P);
      light.use(values);
      g.draw("triangles", cover, 2, 3);
      gl.disable(gl.SCISSOR_TEST);
      if (count && s.here < 1) { gather.use(values); g.draw("points", motes, 4, count); }
      if (body && s.sending > 0.02) { send.use(values); g.draw("points", sent, 4, SENT); }
    },
  };
}
