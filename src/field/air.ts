// The air of the places on the calm pages: mist over the water, sun between the pillars, the shade of leaves on a table, a flame that isn't quite still.
// Each place says what it is, and where its horizon and its light are. `t` stands still for someone who asked for less movement, and so does everything here.
import { SWITCHES } from "@/switches";

/** What kind of air, how far down the water or the ground begins, and where the light comes from: across and down, from 0 to 1. */
export type AirOf = readonly [number, number, number, number];
export const NO_AIR: AirOf = [0, 0, 0, 0];
export const WATER = 1, TEMPLE = 2, TABLE = 3, HALL = 4;

/** `f` is who to look at: across, down, how far they reach. They stay in front of the mist. */
const REAL = `
uniform vec4 AA,AB;
float who(vec2 u,vec4 f,float a,float b){return smoothstep(f.z*a,f.z*b,length((u-f.xy)*vec2(1.,.72)));}
// The camera leans a hand's width from side to side: what is near moves more than what is far, and a person moves as one.
vec2 sway(vec2 u,vec4 a,vec4 f){
  if(a.x<.5||a.x>2.5&&a.x<3.5)return u;
  float near=mix(smoothstep(a.y-.05,1.,u.y),.55,who(u,f,1.5,.6));
  return clamp((u-.5)*.982+.5+vec2(sin(t*.13)*.0085*(near-.28),0.),0.,1.);
}
vec3 breathe(vec3 c,vec2 u,vec4 a,vec4 f,float d){
  if(a.x<.5)return c;
  float m=who(u,f,1.15,.5);vec2 q=u-a.zw;float l=length(q),flame=.5*sin(t*1.7)+.3*sin(t*4.1+1.)+.2*sin(t*7.3+2.);
  if(a.x<1.5){
    float y=u.y-a.y,band=y>0.?smoothstep(.20,0.,y):smoothstep(-.17,0.,y),w=n(vec2(u.x*3.+t*.05,y*9.-t*.02))*.62+n(vec2(u.x*7.-t*.03,y*19.+4.))*.38;
    vec3 fog=mix(c*.45+vec3(.105,.125,.140),vec3(.955,.932,.908),d);
    c=mix(c,fog,band*smoothstep(.24,.78,w)*mix(.62,.58,d)*(1.-.9*m));
    return c+mix(vec3(.030,.034,.036),vec3(.05,.04,.02),d)*exp(-l*3.2)*(1.+.12*sin(t*.4));
  }
  if(a.x<2.5){
    float g=atan(q.x,max(q.y,.001)),beam=smoothstep(.42,.80,n(vec2(g*9.+t*.03,2.))*.6+n(vec2(g*21.-t*.05,7.))*.4)*smoothstep(1.25,.15,l),shade=smoothstep(.34,.66,n(u*vec2(7.,16.)+vec2(t*.07,0.))*.6+n(u*vec2(15.,31.)-vec2(t*.05,0.))*.4),low=smoothstep(a.y,a.y+.08,u.y);
    if(d>.5)return c*mix(1.,mix(.80,1.14,shade),low*(1.-.7*m))+vec3(1.,.95,.74)*beam*.20*(1.-.65*m);
    vec2 r=(u-vec2(.365,.47))*vec2(1.,.8),s=u-vec2(.93,.34);
    return c*mix(.88,1.,m)+vec3(.95,.55,.18)*(exp(-dot(r,r)*42.)*(.17+.035*flame)+exp(-dot(s,s)*26.)*(.13+.02*flame))*(1.-.8*m);
  }
  if(a.x<3.5){
    float leaf=smoothstep(.36,.62,n(vec2(u.x*3.4+u.y*1.6+t*.05,u.y*3.4-u.x*1.2+sin(t*.21)*.25))*.62+n(vec2(u.x*8.+u.y*3.-t*.04,u.y*8.))*.38);
    c*=d>.5?mix(vec3(.78,.80,.84),vec3(1.09,1.06,1.00),leaf):mix(vec3(.50,.50,.56),vec3(1.26,1.16,1.02),exp(-l*l*1.9))*(1.+.035*flame);
    return c;
  }
  // the hall: light where someone stands, and less of it towards the walls
  vec2 s=(u-vec2(f.x,.80))*vec2(1.,1.25);float pool=exp(-dot(s,s)*3.4),g=atan(q.x,max(q.y,.001)),beam=smoothstep(.45,.85,n(vec2(g*8.+t*.02,5.)))*smoothstep(1.2,.2,l);
  return d>.5?c*mix(.90,1.08,pool)+vec3(1.,.94,.82)*beam*.13*(1.-.6*m):c*mix(vec3(.62,.62,.72),vec3(1.14,1.08,1.),max(pool,m*.75));
}
// What floats in it: seeds, dust, and at night a firefly here and there. Squares, as everything on these pages.
vec3 floating(vec2 p,vec4 a,vec4 f,float d){
  if(a.x<.5||a.x>2.5&&a.x<3.5)return vec3(0.);
  vec3 o=vec3(0.);
  for(int i=0;i<2;i++){
    float k=float(i),big=mix(74.,118.,k);vec2 r=p+vec2(sin(t*.09+k*2.)*30.+t*(3.+k*2.),t*(k<.5?-2.:3.)),b=floor(r/big),e=(vec2(h(b+k*31.),h(b+k*31.+7.))*.7+.15)*big;
    e+=vec2(sin(t*.7+h(b)*40.),cos(t*.6+h(b+3.)*40.))*6.;vec2 z=abs(r-b*big-e);float near=max(z.x,z.y),is=step(h(b+k*13.+1.),mix(.34,.20,k)),on=smoothstep(.1,.9,sin(t*(.5+h(b+5.))+h(b+9.)*40.));
    vec3 tint=d>.5?vec3(1.,.98,.93)*.55:(k>.5&&a.x<2.5?vec3(1.,.72,.26)*on:vec3(.62,.72,.78)*.30);
    o+=tint*is*(step(near,mix(1.,1.6,k))+.16*exp(-dot(z,z)*.03)*step(near,9.)*(1.-d)*k);
  }
  return o*(1.-who(uv(p),f,1.25,.8)); // nothing lands on a face
}
vec3 fromA(vec2 p){vec2 u=uv(p);return breathe(grade(texture(A,sway(u,AA,FA)).rgb,u,FA,dA),u,AA,FA,dA);}
vec3 fromB(vec2 p){vec2 u=uv(p);return breathe(grade(texture(B,sway(u,AB,FB)).rgb,u,FB,dB),u,AB,FB,dB);}
`;
/** Without the switch every picture is shown as it was. */
const PLAIN = `
vec3 fromA(vec2 p){vec2 u=uv(p);return grade(texture(A,u).rgb,u,FA,dA);}
vec3 fromB(vec2 p){vec2 u=uv(p);return grade(texture(B,u).rgb,u,FB,dB);}
`;
export const airs = (on: boolean) => (on ? REAL : PLAIN);
export const AIR = airs(SWITCHES.places);
/** The last touch on the picture, where it is whole. */
export const FLOATING = SWITCHES.places ? "if(g<2.)col+=there?floating(p,AB,FB,dB):floating(p,AA,FA,dA);" : "";
