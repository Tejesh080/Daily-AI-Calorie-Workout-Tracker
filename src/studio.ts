// What the two pictures of the owner's 3D man have in common: the dark studio with its light, what he is made of, and the reading of his files.
// "Muscles this week" is src/body3d.ts, the exercises are src/moves/man.ts; each loads this together with itself.
import { readFiles, type BodyHalf, type Skin } from './body.worker';

const FILES: Record<string, string> = import.meta.glob('./objects/*.bin', { eager: true, query: '?url', import: 'default' });

// A dark studio that stands still while the body turns: a wide window above on the left, a narrow one on the right and two strong ones behind.
// Edges, fibres and the weave of the cloth are worked out for each pixel, so they stay sharp however close the eye goes.
export const LIGHT = `float win(vec3 r, vec3 d, vec2 h, float b){
  float k=dot(r,d); if(k<=0.) return 0.; vec3 s=normalize(cross(vec3(0.,1.,0.),d)), u=cross(d,s);
  vec2 q=abs(vec2(dot(r,s),dot(r,u)))/k, m=1.-smoothstep(max(h-b,0.),h+b,q); return m.x*m.y;
}
vec3 room(vec3 r, float b){
  vec3 c=mix(vec3(.012,.013,.015),vec3(.12,.125,.135),smoothstep(-.5,1.,r.y));
  c+=vec3(1.,.985,.955)*3.4*win(r,normalize(vec3(-.52,.60,.60)),vec2(.40,.52),b);
  c+=vec3(.93,.96,1.)*1.5*win(r,normalize(vec3(.84,.16,.52)),vec2(.13,.95),b);
  c+=vec3(.94,.97,1.)*2.7*win(r,normalize(vec3(.74,.30,-.60)),vec2(.34,1.1),b);
  c+=vec3(.94,.97,1.)*2.2*win(r,normalize(vec3(-.80,.22,-.56)),vec2(.26,1.1),b);
  return c;
}
/** Light that fades out around the side of a round thing, with no edge where it ends. */
float soft(float d, float w){ d=max((d+w)/(1.+w),0.); return d*d*(1.5-.5*d); }
`;
/**
 * The colour of a muscle that worked, in light as the shader reckons with it: from hardly more than one that did not, to full lime. It goes from the
 * one to the other by the sets of the week, so what got one set does not look like what got ten (28 December 2026: both were the same lime).
 */
export const LIME = { least: [0.058, 0.078, 0.034], most: [0.3, 0.52, 0.008] } as const;
const vec = (c: readonly number[]) => `vec3(${c.map((x) => x.toFixed(3)).join(',')})`;
export const FRAG = `
#extension GL_OES_standard_derivatives : enable
precision highp float; varying vec3 N, P; varying vec4 V, T; varying vec2 C; uniform float dim;
${LIGHT}/** The slope of fine lines at x, w of them to a decimetre: gone before they would be finer than a pixel. */
float rib(float x, float w, float a, float px){ return a*cos(x*w)*(1.-smoothstep(.5,1.7,px*w)); }
void main(){
  vec3 n=normalize(N);
#ifdef MAN
  vec3 flat_=normalize(cross(dFdx(P),dFdy(P))); n=normalize(mix(flat_,n,.8+.2*T.y)); // skin that was folded away opens as it likes: it looks where it lies
  n=normalize(n+vec3(0.,0.,max(0.,.12-n.z))); // and in a fold a direction may point away from the eye: white specks
#endif
  float e=V.y, ao=V.z, furrow=V.w, cloth=T.x, mus=T.z, hair=0., lit=mus*step(.001,V.x), glow=0.;
#ifdef HER
  hair=T.w; glow=cloth*furrow*step(.001,V.x); furrow*=1.-cloth; // over a muscle the cloth says how far inside it a place is
#endif
  float fx=C.x, px=length(vec2(dFdx(fx),dFdy(fx))), py=length(vec2(dFdx(C.y),dFdy(C.y))), ep=length(vec2(dFdx(e),dFdy(e)))+1e-5;
  // across the fibres: thick bundles that wander a little, and fine ones between them
  float bend=fx+.030*sin(C.y*2.3+fx*3.1)+.012*sin(C.y*6.1+fx*7.);
  float run=.7+.3*sin(C.y*1.7+fx*4.3), slope=(rib(bend,19.,.07,px)+rib(bend+.3,43.,.09,px)*run+rib(bend,101.,.13,px)+rib(bend,227.,.13,px)+rib(bend,470.,.12,px))*mus*smoothstep(.012,.10,e)*(1.-furrow*.7);
#ifdef MAN
  slope*=T.y; // it has no fibres
#endif
  float knit=rib(fx,250.,.11,px), row=rib(C.y,250.,.09,py); slope=mix(slope,knit,cloth);
  vec3 sx=dFdx(P), sy=dFdy(P), r1=cross(sy,n), r2=cross(n,sx); float det=dot(sx,r1); vec3 g=dFdx(fx)*r1+dFdy(fx)*r2, g2=dFdx(C.y)*r1+dFdy(C.y)*r2;
  n=normalize(n-(slope*g+cloth*row*g2)/(abs(det)+1e-9)*sign(det));
  // what it is made of
  float line=1.-smoothstep(.010-ep*.7,.030+ep*.7,e), deep=clamp(furrow+line*mus,0.,1.);
  vec3 skin=mix(vec3(.066,.071,.081),vec3(.014,.015,.018),furrow*.75);
  vec3 cold=vec3(.050,.054,.062);
  vec3 lime=mix(${vec(LIME.least)},${vec(LIME.most)},V.x);
  lime*=mix(.62,1.,smoothstep(.0,.22,e))*(1.+slope*.6);
  lime=mix(lime,cold*.55+lime*vec3(.13,.17,.13),dim*(1.-T.y));
  vec3 c=mix(mix(skin,cold,mus),lime,lit); c=mix(c,mix(vec3(.008),vec3(.010,.024,.002),lit),deep*.92*mus);
  float stitch=cloth*(1.-smoothstep(.006,.006+max(.004,ep),abs(e-.072)))*smoothstep(-.2,.3,sin(fx*62.))*(1.-smoothstep(.010,.030,px));
  c=mix(c,vec3(.0105,.0110,.0125)*(1.+.8*knit+.6*row),cloth); c+=stitch*vec3(.030,.032,.036);
#ifdef HER
  c=mix(c,lime*(.50+.22*knit+.18*row),glow*.92);
  c=mix(c,vec3(.0125,.0130,.0150),hair);
#endif
  // light
  vec3 dif=vec3(.13,.14,.155)*(.6+.4*n.y);
  float d1=dot(n,vec3(-.52,.60,.61)), d2=dot(n,vec3(.84,.16,.52)), d3=dot(n,vec3(.74,.30,-.60)), d4=dot(n,vec3(-.80,.22,-.56));
  dif+=vec3(1.62,1.59,1.52)*soft(d1,.45)+vec3(.34)*soft(d2,.5)+vec3(.95,.98,1.03)*soft(d3,.1)+vec3(.8,.83,.87)*soft(d4,.1);
  vec3 eyeTo=vec3(0.,0.,1.), r=reflect(-eyeTo,n); float f=pow(1.-max(n.z,0.),5.), open=ao*(1.-deep*.85);
  vec3 sharp=room(r,mix(.34,.12,max(cloth,1.-mus))), wide=room(r,.55);
  float s1=mix(.026+.42*f,.010+.14*f,cloth), s2=mix(.018+.18*f,.022+.26*f,cloth); s1*=mix(.75,1.,lit);
#ifdef HER
  s1=mix(s1,.020+.22*f,hair); s2=mix(s2,.034+.20*f,hair);
#endif
  vec3 o=c*dif*mix(ao*ao,ao,.35)+(sharp*s1+wide*s2)*open;
  o+=lime*lit*(1.-deep)*.05*T.y;
  // He stands on a coloured wall, not in the dark: the dull metal a little lighter, and light from the window along his edge.
  o*=mix(1.22,1.,lit); o+=vec3(.20,.19,.175)*pow(1.-max(n.z,0.),2.)*soft(dot(n,vec3(-.8,.55,.23)),.35)*open*mix(1.,.3,lit);
  o*=1.05; float m=max(o.r,max(o.g,o.b)); if(m>.62) o=mix(o*((.62+.38*(1.-exp(-(m-.62)/.38)))/m),vec3(.62+.38*(1.-exp(-(m-.62)/.38))),smoothstep(1.1,3.2,m)*.6);
  gl_FragColor=vec4(pow(o,vec3(.4545)),1.);
}`;

/** A phone that would struggle, or somebody who saves data, keeps the lighter body. */
export const small = () => {
  const n = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean; effectiveType?: string } };
  return (n.deviceMemory ?? 8) <= 3 || !!n.connection?.saveData || /2g|3g/.test(n.connection?.effectiveType ?? '');
};
const away = (urls: string[]) =>
  new Promise<BodyHalf>((done, no) => {
    const w = new Worker(new URL('./body.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<BodyHalf | null>) => { w.terminate(); if (e.data) done(e.data); else no(new Error('body')); }; // prettier-ignore
    w.onerror = () => { w.terminate(); no(new Error('body')); }; // prettier-ignore
    w.postMessage(urls);
  });
/** Read beside the page; where a worker cannot start, in it. */
export function read(...names: string[]) {
  const urls = names.map((n) => new URL(FILES[`./objects/${n}.bin`], location.href).href);
  return away(urls).catch(() => readFiles(urls));
}
/** The body that can move (src/moves/man.ts). */
export const readMan = () => read('body-light', 'man-bones') as Promise<Skin>;
/** Hers: made as his is, by scripts/muscles_3d/her/ship.py. */
export const readHer = () => read('her-body', 'her-bones') as Promise<Skin>;
