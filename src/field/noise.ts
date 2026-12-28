// What the picture, the dust and the words all need to agree on: noise, where the picture ends, and its colours.

export const COMMON = `#version 300 es
precision highp float;
uniform vec2 S;               // the page, in css pixels
uniform float t,tall,k,P,back,keep;
uniform vec3 M,page,ink;
uniform vec4 FA,FB;           // who to look at in each picture
uniform float dA,dB,hasA,hasB;
uniform sampler2D A,B;

float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
vec2 curl(vec2 p){float e=.35;return vec2(n(p+vec2(0,e))-n(p-vec2(0,e)),n(p-vec2(e,0))-n(p+vec2(e,0)));}

// How much of the picture is left at a point: 1 solid, 0 page. The edge wanders slowly.
// On a laptop the picture is on the right and ends towards the left. On a tall screen it is on top and ends downwards.
// Words come first: past \`keep\`, where they begin, nothing of the picture is left.
float raw(vec2 p){
  float a=mix(p.y*.0017,p.x*.0045,tall);
  float w=n(vec2(a*1.9,t*.035))*.58+n(vec2(a*5.3+9.,t*.06))*.28+n(vec2(a*15.,t*.1+4.))*.14-.5;
  float v=(mix(p.x/S.x-.475-.075*back,.470-.62*back-p.y/S.y,tall)+w*mix(.19,.10,tall))/mix(.19,.13,tall);
  float room=mix((p.x-keep)/(S.x*.17)+w*.22*smoothstep(keep,keep+S.x*.08,p.x),(keep-p.y)/(S.y*.085)+w*.5*smoothstep(keep,keep-S.y*.04,p.y),tall);
  return min(v,room);
}
float solid(vec2 p){return clamp(raw(p),0.,1.);}
// The picture is a square that covers its half of the page and hangs from the top, so a wide half never cuts off a head.
vec2 uv(vec2 p){
  vec2 b=mix(vec2(S.x*.50,S.y),vec2(S.x,S.y*.50),tall),o=mix(vec2(S.x*.50,0.),vec2(0.),tall);
  float m=max(b.x,b.y);
  return clamp((p-o-vec2(b.x,m)*.5)/m+.5,0.,1.);
}

// The person keeps their colour, the place falls back: into the dark at night, into the page by day.
vec3 grade(vec3 c,vec2 u,vec4 f,float d){
  float l=dot(c,vec3(.3,.59,.11)),m=smoothstep(f.z*1.75,f.z*.5,length((u-f.xy)*vec2(1.,.72)));
  if(d>.5){c=mix(vec3(l),c,mix(f.w,.90,m));return mix(mix(c,page,mix(.34,.10,f.w)),c*1.02,m);}
  c=mix(vec3(l)*vec3(.93,.99,1.05),c,mix(f.w,.88,m));
  return c*mix(mix(.34,.74,f.w),1.08,m);
}
vec3 fromA(vec2 p){vec2 u=uv(p);return grade(texture(A,u).rgb,u,FA,dA);}
vec3 fromB(vec2 p){vec2 u=uv(p);return grade(texture(B,u).rgb,u,FB,dB);}

// When each spot lets go of the old picture and takes on the new one.
float leave(vec2 p){return clamp((.76*n(p*.0050+3.1)+.24*h(floor(p/4.))-.14)/.72,.002,1.);}
float land(vec2 p){return clamp((.76*n(p*.0050+40.)+.24*h(floor(p/4.)+9.)-.14)/.72,0.,.998);}
`;
