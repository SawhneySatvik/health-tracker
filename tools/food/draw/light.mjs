// How a dish is lit. A dish is a height and a colour for every point, seen from straight above. Light is followed from the window (day) or the lamp (night)
// past everything that stands in its way, so bowls throw soft shadows and glossy things shine. The programs run on the graphics card of the browser that draws them.

/** Small helpers every dish may use. `p` goes from -1 to 1, up is up. */
export const HELP = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
#define C(r,g,b) pow(vec3(r,g,b),vec3(2.2))
const float TAU=6.2831853;
float h1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec4 h4(vec2 p){vec4 q=fract(vec4(p.xyxy)*vec4(.1031,.1030,.0973,.1099));q+=dot(q,q.wzxy+33.33);return fract((q.xxyz+q.yzzw)*q.zywx);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.1;a*=.5;}return s;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
/** Round specks of all sizes, on this part of the places. */
float dots(vec2 p,float of){vec2 i=floor(p),f=fract(p);float s=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 j=i+vec2(x,y);vec4 r=h4(j+3.3);if(r.w<of){float w=.12+.32*r.z;s=max(s,smoothstep(w,w*.5,length(vec2(x,y)+r.xy-f)));}}return s;}
/** What is at a point: how high, which colour, how rough, how much light goes into it, is it metal, is it there at all. */
struct S{float h;vec3 c;float rough;float in_;float metal;float m;};
void put(inout S s,float h,vec3 c,float rough,float in_){if(h>s.h){s.h=h;s.c=c;s.rough=rough;s.in_=in_;s.metal=0.;s.m=1.;}}
/** The tops of simple bodies. Below -1 there is nothing. */
float egg(vec2 q,float a,float b,float c){float d=1.-q.x*q.x/(a*a)-q.y*q.y/(b*b);return d>0.?c*sqrt(d):-9.;}
float rod(vec2 q,float l,float r){q.x-=clamp(q.x,-l,l);float d=r*r-dot(q,q);return d>0.?sqrt(d):-9.;}
float box(vec2 q,vec2 b,float r){vec2 d=abs(q)-b+r;float o=length(max(d,0.))+min(max(d.x,d.y),0.);return o<r?-r+sqrt(max(0.,r*r-max(o,0.)*max(o,0.))):-9.;}
/** A leaf, pointed at both ends. */
float leaf(vec2 q,float l,float w){float x=q.x/l;if(abs(x)>1.)return -9.;float e=w*(1.-x*x)*(1.-.25*x)-abs(q.y);return e>0.?.012*min(1.,e/w*4.)-.004*smoothstep(.0035,0.,abs(q.y)):-9.;}
`;

export const VERTEX = `#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0,1);}`;

/** Follows the light. Colour with alpha: outside a dish only its shadow is left, so it can be laid on any plate. */
export const TRACE = `${HELP}
uniform sampler2D H,K,was;uniform vec2 size;uniform float turn,day,top,whole;out vec4 o;
uint seed;float rnd(){seed=seed*747796405u+2891336453u;uint w=((seed>>((seed>>28u)+4u))^seed)*277803737u;return float((w>>22u)^w)/4294967296.;}
vec2 uv(vec2 p){return p*.5+.5;}
float high(vec2 p){return textureLod(H,uv(p),0.).x;}
/** Does this ray get away? Gives where it is stopped. */
bool free(vec3 at,vec3 d,out vec2 hit){
  float t=.004*(.6+.8*rnd());
  for(int i=0;i<44;i++){vec3 q=at+d*t;if(q.z>top||abs(q.x)>1.||abs(q.y)>1.)return true;if(high(q.xy)>q.z+.001){hit=q.xy;return false;}t*=1.125+.05*rnd();t+=.0012;}
  return true;
}
vec3 around(vec3 n_){float a=rnd()*TAU,z=rnd()*2.-1.,r=sqrt(max(0.,1.-z*z));return normalize(n_+vec3(r*cos(a),r*sin(a),z)*.999);}
/** The room: a tall window by day, one warm lamp by night, both up and to the left. */
const vec3 DAY=vec3(-.52,.50,.69),NIGHT=vec3(-.50,.56,.66);
vec3 room(vec3 d,bool shine){
  vec3 to=normalize(day>.5?DAY:NIGHT);float a=dot(d,to);
  if(day>.5){vec3 c=mix(vec3(.50,.46,.42),vec3(.80,.86,.95),smoothstep(-.1,.9,d.z*.6+a*.5))*.82;if(shine){vec2 w=vec2(dot(d,normalize(cross(to,vec3(0,0,1)))),dot(d,normalize(cross(to,cross(to,vec3(0,0,1))))));float pane=smoothstep(.30,.26,abs(w.x))*smoothstep(.40,.36,abs(w.y))*smoothstep(.008,.02,abs(w.x))*smoothstep(.008,.02,abs(w.y+.05));c+=vec3(1.,.97,.9)*5.5*pane*step(0.,a);}return c;}
  vec3 c=mix(vec3(.050,.040,.036),vec3(.085,.085,.115),d.z)*1.15;if(shine)c+=vec3(1.,.66,.34)*15.*smoothstep(.955,.985,a)+vec3(1.,.55,.25)*.9*smoothstep(.72,.98,a);return c;
}
vec3 lamp(vec3 n_,vec3 at,float in_,out float light){
  vec3 to=normalize((day>.5?DAY:NIGHT)*(day>.5?5.:4.)+vec3(rnd()-.5,rnd()-.5,rnd()-.5)*(day>.5?2.6:1.15));vec2 no;
  float face=(dot(n_,to)+in_*.45)/(1.+in_*.45);light=0.;if(face<=0.)return vec3(0);
  light=free(at,to,no)?1.:in_*.22;light*=face;return light*(day>.5?vec3(1.62,1.52,1.36):vec3(2.9,1.78,.92));
}
void main(){
  ivec2 me=ivec2(gl_FragCoord.xy);seed=uint(me.x*1973+me.y*9277+int(turn)*26699)|1u;for(int i=0;i<3;i++)rnd();
  vec3 sum=vec3(0);float cover=0.;const int N=4;
  for(int k=0;k<N;k++){
    vec2 p=(gl_FragCoord.xy+vec2(rnd(),rnd())-.5)/size*2.-1.;vec4 a=textureLod(H,uv(p),0.),b=textureLod(K,uv(p),0.);
    float e=1.6/size.x,h=a.x,l=0.;vec3 at=vec3(p,h+.0015),n_=normalize(vec3(high(p-vec2(e,0))-high(p+vec2(e,0)),high(p-vec2(0,e))-high(p+vec2(0,e)),2.*e));vec2 hit;
    if(a.w<.5&&whole<.5){ // the plate beside it: how much light does the dish take away?
      vec3 up=vec3(0,0,1);float full;vec3 to=lamp(up,at,0.,l);full=dot(normalize(day>.5?DAY:NIGHT),up);vec3 d=around(up);float sky=free(at,d,hit)?1.:.25;
      float part=day>.5?.52:.80,far=max(abs(p.x),abs(p.y));cover+=clamp(1.-(part*l/full+(1.-part)*sky),0.,1.)*smoothstep(1.,.80,far);continue; // gone before the picture ends
    }
    vec3 c=b.rgb,light=lamp(n_,at,a.z,l);
    vec3 d=around(n_);light+=free(at,d,hit)?room(d,false):textureLod(K,uv(hit),0.).rgb*(day>.5?vec3(.75):vec3(.34,.22,.13));
    // what shines
    float r=a.y;vec3 see=vec3(0,0,1);vec3 bend=normalize(n_+(vec3(rnd(),rnd(),rnd())+vec3(rnd(),rnd(),rnd())-1.)*r*r*1.15);vec3 out_=reflect(-see,bend);vec3 shine=vec3(0);
    if(out_.z>.02){shine=free(at,out_,hit)?room(out_,true):textureLod(K,uv(hit),0.).rgb*(day>.5?vec3(.8):vec3(.36,.24,.14));}
    float f=.04+.96*pow(1.-clamp(dot(see,bend),0.,1.),5.);
    vec3 v=b.a>.5?c*(shine*1.05+light*.10):c*light*(1.-f)*.62+shine*f*(1.-.55*r);
    sum+=v;cover+=1.;
  }
  o=textureLod(was,gl_FragCoord.xy/size,0.)+vec4(sum,cover)/float(N);
}`;

/** The sum so far, as a picture. The colours are gently pressed together, as on film. */
export const SHOW = `${HELP}
uniform sampler2D was;uniform vec2 size;uniform float turn,day,whole;out vec4 o;
vec3 film(vec3 x){x*=day>.5?.80:1.02;return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec4 s=texelFetch(was,ivec2(gl_FragCoord.xy),0)/turn;vec3 c=s.a>.001?s.rgb/s.a:vec3(0);float body=s.a;c=pow(film(c*1.0),vec3(1./2.2));o=vec4(c*body,body);}`;
