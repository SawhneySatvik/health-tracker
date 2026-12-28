// The place itself, which breaks into 2, 4, 8 and 16 pixel squares towards the page, and the page's own grid of dots.
import { COVER, type Gpu, type Values } from "./gl";
import { FLOATING } from "./air";
import { COMMON } from "./noise";

const VERTEX = `#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0,1);}`;

const FRAGMENT = `${COMMON}
out vec4 o;
void main(){
  vec2 p=vec2(gl_FragCoord.x,S.y*P-gl_FragCoord.y)/P,b=floor(p/16.),bc=(b+.5)*16.;
  float push=M.z*exp(-dot(bc-M.xy,bc-M.xy)/7000.),edge=raw(bc);

  // the nearer the edge, the larger the squares
  float s=clamp(edge,0.,1.)-push*.75,q=s+(h(b+2.)-.5)*.24*step(s,.985);
  float g=q>.90?1.:q>.64?4.:q>.36?8.:16.;
  vec2 c=floor(p/g),at=g<2.?p:(c+.5)*g;
  float sc=clamp(solid(at)-push*.75,0.,1.),on=1.,square=1.;
  if(g>1.){
    on=step(h(c*1.7+g)+.0002,pow(min(sc*1.1,1.),1.35))*step(.001,sc);
    vec2 f=abs(fract(p/g)-.5);
    square=step(max(f.x,f.y),.5-mix(.04,.22,h(c+5.))*(.35+g/16.));
  }

  vec2 pc=(floor(at/4.)+.5)*4.;
  bool here=hasA>.5&&leave(pc)>k*2.,there=hasB>.5&&land(pc)<=(k-.5)*2.;
  float m=on*square*((here||there)?1.:0.);
  vec3 col=page;
  if(m>0.){
    col=there?fromB(at):fromA(at);
    ${FLOATING}
    col=mix(page,col,mix(mix(.55,1.,sc),1.,step(g,1.)));
    // on a tall screen the header sits on the picture, so the top gives way to the page
    col=mix(page,col,mix(1.,mix(.22,1.,smoothstep(0.,130.,p.y)),tall));
  }

  // the page's grid, brighter in slow drifting patches, near the picture, and under the pointer
  vec2 f=p-bc;
  float spot=step(max(abs(f.x),abs(f.y)),.75),near=smoothstep(-1.6,.1,edge),drift=smoothstep(.52,.82,n(b*.10+vec2(t*.05,-t*.035)));
  float al=spot*(.105+.13*drift*h(b+7.)+.17*near*h(b+3.)+.55*push+.20*sin(3.1416*k)*n(b*.16+k*3.));
  o=vec4(mix(mix(page,ink,al),col,m),1.);
}`;

export interface Layer { draw(values: Values): void }

export function picture(g: Gpu): Layer {
  const program = g.program(VERTEX, FRAGMENT), cover = g.buffer(COVER);
  return { draw(values) { program.use(values); g.draw("triangles", cover, 2, 3); } };
}
