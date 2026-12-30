// The app's own live man and woman (src/moves), standing in this prototype's room: the same bodies, bones and exercises. New is only the
// light, which is the sun, the wall and the floor of the room (light.js), and the camera, which is the room's too. The shadow is drawn by the
// room: limbs() and discs() say where one falls from.
import { SIZE, readBody, readSkin, type Skin } from '../../../src/body.worker';
import { BONES, add, duals, mid, mul, pose, rad, rotate, type Half, type Key, type V3 } from '../../../src/moves/bones';
import { MOTION, become } from '../../../src/moves/motions';
import { effort, keyAt, repMs, type Motion } from '../../../src/moves/play';
import { REACH, meshOf, putsOf, type MeshName, type Put } from '../../../src/moves/props';
import { OWN, type Act } from './acts';

/** Where the eye is: the place on the stage where his feet stand, pixels for a decimetre there, how far away it is and how far it looks down. */
export interface Cam { x: number; y: number; s: number; away: number; pitch: number }
/** The light, as the room has it: towards the sun, its colour, and what comes from the wall, from the floor and from the bright patch. */
export interface Light { sun: V3; beam: V3; wall: V3; floor: V3; patch: V3 }
type Ball = [x: number, y: number, z: number, r: number];
type Prog = { pr: WebGLProgram; u: (n: string) => WebGLUniformLocation | null };
const mirrored = ([x, y, z]: V3): V3 => [-x, y, z];
const TIPS = [12, 14, 16, 18, 21];
const BALLS = 26;

const CAM = `
uniform vec4 turn; uniform vec2 fit, off; uniform float away, grow; varying vec3 N, P;
vec3 cam(vec3 v){ vec3 q=vec3(v.x*turn.y+v.y*turn.x, v.z, v.x*turn.x-v.y*turn.y); return vec3(q.x, q.y*turn.w-q.z*turn.z, q.y*turn.z+q.z*turn.w); }
void put(){ float w=1.-P.z/away; gl_Position=vec4(P.x*fit.x+off.x*w,P.y*fit.y+off.y*w,-P.z*.02*w,w); }`;
// The skin follows its bones as in src/moves/man.ts.
const MAN = `
attribute vec3 p; attribute vec3 n; attribute vec2 k; attribute vec2 a; attribute vec2 c; attribute vec4 bi; attribute vec4 bw;
uniform float side, L[12]; uniform vec4 Q[${BONES * 2}], M[4]; varying vec4 V, T; varying vec2 C;${CAM}
void main(){
  float under=step(31.5,k.x), fresh=step(15.5,k.x)*(1.-under), g=k.x-16.*fresh-32.*under, l=0.; for(int i=0;i<10;i++) if(abs(float(i)-g)<.5) l=L[i];
  vec4 r=vec4(0.), d=vec4(0.), r0=Q[int(bi.x)*2];
  for(int i=0;i<4;i++){
    float w=i==0?bw.x:i==1?bw.y:i==2?bw.z:bw.w; if(w<=0.) continue;
    int j=int(i==0?bi.x:i==1?bi.y:i==2?bi.z:bi.w)*2; vec4 x=Q[j], y=Q[j+1]; if(p.x<.00002){ if(j==44){ x=M[0]; y=M[1]; } if(j==10){ x=M[2]; y=M[3]; } }
    w*=dot(x,r0)<0.?-1.:1.; r+=x*w; d+=y*w;
  }
  float m=1./length(r); r*=m; d*=m;
  vec3 q=p*21.8444667; q+=2.*cross(r.xyz,cross(r.xyz,q)+r.w*q); q+=2.*(r.w*d.xyz-d.w*r.xyz+cross(r.xyz,d.xyz));
  vec3 u=n+2.*cross(r.xyz,cross(r.xyz,n)+r.w*n);
  if(p.x<.00002) q.x=u.x=0.;
  q.x*=side; u.x*=side; P=cam(q*grow); N=cam(u); V=vec4(l,k.y/254.*.4,a); C=c*vec2(32.767,327.67);
  T=vec4(max(under,abs(g-11.)<.5?1.:0.),1.-fresh*min((k.y-200.)/4.,1.),g<9.5?1.-under:0.,abs(g-12.)<.5?1.:0.); put();
}`;
const THING = `
attribute vec3 p; attribute vec3 n; attribute float k; uniform vec4 rq; uniform vec3 at, size; uniform float side; varying float K; varying vec3 W;${CAM}
vec3 rot(vec3 v){ return v+2.*cross(rq.xyz,cross(rq.xyz,v)+rq.w*v); }
void main(){ vec3 q=rot(p*size)+at, u=rot(n/size); q.x*=side; u.x*=side; W=q; P=cam(q*grow); N=cam(u); K=k; put(); }`;
/** The room as his skin and his weights mirror it: the window on the sun's side, the bright patch on the other, and the wall all around. */
const LIGHT = `
uniform vec3 sunAt, beam, wall, ground, patch_;
float win(vec3 r, vec3 d, vec2 h, float b){
  float k=dot(r,d); if(k<=0.) return 0.; vec3 s=normalize(cross(vec3(0.,1.,0.),d)), u=cross(d,s);
  vec2 q=abs(vec2(dot(r,s),dot(r,u)))/k, m=1.-smoothstep(max(h-b,0.),h+b,q); return m.x*m.y;
}
vec3 over(){ return normalize(vec3(-sign(sunAt.x+.001)*.84,.16,.52)); }
vec3 behind(float s){ return normalize(vec3(s*.76,.30,-.60)); }
vec3 room(vec3 r, float b){
  vec3 c=mix(ground,wall,smoothstep(-.6,.5,r.y));
  c+=beam*3.1*win(r,sunAt,vec2(.40,.52),b);
  c+=patch_*1.5*win(r,over(),vec2(.30,.95),b);
  c+=patch_*2.6*win(r,behind(1.),vec2(.34,1.1),b)+patch_*2.2*win(r,behind(-1.),vec2(.26,1.1),b);
  return c;
}
float soft(float d, float w){ d=max((d+w)/(1.+w),0.); return d*d*(1.5-.5*d); }
vec3 falls(vec3 n){
  return mix(ground,wall,.5+.5*n.y)*1.25+beam*1.55*soft(dot(n,sunAt),.42)+patch_*(.42*soft(dot(n,over()),.5)+1.05*soft(dot(n,behind(1.)),.1)+.9*soft(dot(n,behind(-1.)),.1));
}
`;
const THINGF = `
#extension GL_OES_standard_derivatives : enable
precision highp float; varying vec3 N, P, W; varying float K; uniform vec4 S[${BALLS}];
${LIGHT}float dim(vec3 w, vec4 s, float up){ vec2 d=w.xy-s.xy; float h=max(s.z-w.z-s.w*.6,0.)+.12, r2=s.w*s.w, a=r2/(r2+h*h*1.2+dot(d,d)*1.15); return 1.-up*a*a/(1.+h*.35); }
void main(){
  vec3 n=normalize(N), r=reflect(vec3(0.,0.,-1.),n); float f=pow(1.-max(n.z,0.),5.), steel=step(.5,K)*step(K,1.5), lime=step(1.5,K)*step(K,2.5), hide=step(2.5,K)*step(K,3.5), paint=step(3.5,K)*step(K,4.5), latex=step(4.5,K);
  vec3 c=vec3(.018,.019,.021)*(1.-steel-lime-hide-paint-latex)+steel*vec3(.30,.285,.265)+lime*vec3(.26,.46,.012)+hide*vec3(.030,.031,.034)+paint*vec3(.030,.032,.036)+latex*vec3(.36,.26,.15);
  float o=1.; for(int i=0;i<${BALLS};i++) if(S[i].w>0.&&S[i].z>W.z-.4) o*=dim(W,S[i],.62); o=mix(1.,o,1.-.6*steel);
  float blur=mix(mix(.5,.22,steel),.34,paint), much=steel*(.40+.5*f)+(1.-steel)*(.03+.25*f)+paint*.02;
  vec3 q=c*falls(n)*mix(1.,.55,steel)+room(r,blur)*much*mix(vec3(1.),vec3(1.,.965,.92),steel); q*=o; q=q/(1.+.35*q); gl_FragColor=vec4(pow(q,vec3(.4545)),1.);
}`;
// What he is made of, as in src/studio.ts: graphite, with the working muscles in the app's lime.
const SKIN = `
#extension GL_OES_standard_derivatives : enable
precision highp float; varying vec3 N, P; varying vec4 V, T; varying vec2 C;
${LIGHT}float rib(float x, float w, float a, float px){ return a*cos(x*w)*(1.-smoothstep(.5,1.7,px*w)); }
void main(){
  vec3 n=normalize(N);
  vec3 flat_=normalize(cross(dFdx(P),dFdy(P))); n=normalize(mix(flat_,n,.8+.2*T.y));
  n=normalize(n+vec3(0.,0.,max(0.,.12-n.z)));
  float e=V.y, ao=V.z, furrow=V.w, cloth=T.x, mus=T.z, hair=0., lit=mus*step(.001,V.x), glow=0.;
#ifdef HER
  hair=T.w; glow=cloth*furrow*step(.001,V.x); furrow*=1.-cloth;
#endif
  float fx=C.x, px=length(vec2(dFdx(fx),dFdy(fx))), py=length(vec2(dFdx(C.y),dFdy(C.y))), ep=length(vec2(dFdx(e),dFdy(e)))+1e-5;
  float bend=fx+.030*sin(C.y*2.3+fx*3.1)+.012*sin(C.y*6.1+fx*7.);
  float run=.7+.3*sin(C.y*1.7+fx*4.3), slope=(rib(bend,19.,.07,px)+rib(bend+.3,43.,.09,px)*run+rib(bend,101.,.13,px)+rib(bend,227.,.13,px)+rib(bend,470.,.12,px))*mus*smoothstep(.012,.10,e)*(1.-furrow*.7);
  slope*=T.y;
  float knit=rib(fx,250.,.11,px), row=rib(C.y,250.,.09,py); slope=mix(slope,knit,cloth);
  vec3 sx=dFdx(P), sy=dFdy(P), r1=cross(sy,n), r2=cross(n,sx); float det=dot(sx,r1); vec3 g=dFdx(fx)*r1+dFdy(fx)*r2, g2=dFdx(C.y)*r1+dFdy(C.y)*r2;
  n=normalize(n-(slope*g+cloth*row*g2)/(abs(det)+1e-9)*sign(det));
  float line=1.-smoothstep(.010-ep*.7,.030+ep*.7,e), deep=clamp(furrow+line*mus,0.,1.);
  vec3 skin=mix(vec3(.066,.069,.076),vec3(.014,.015,.018),furrow*.75), cold=vec3(.052,.054,.059);
  vec3 lime=mix(vec3(.058,.078,.034),vec3(.300,.520,.008),V.x);
  lime*=mix(.62,1.,smoothstep(.0,.22,e))*(1.+slope*.6);
  vec3 c=mix(mix(skin,cold,mus),lime,lit); c=mix(c,mix(vec3(.008),vec3(.010,.024,.002),lit),deep*.92*mus);
  float stitch=cloth*(1.-smoothstep(.006,.006+max(.004,ep),abs(e-.072)))*smoothstep(-.2,.3,sin(fx*62.))*(1.-smoothstep(.010,.030,px));
  c=mix(c,vec3(.0105,.0110,.0125)*(1.+.8*knit+.6*row),cloth); c+=stitch*vec3(.030,.032,.036);
#ifdef HER
  c=mix(c,lime*(.50+.22*knit+.18*row),glow*.92);
  c=mix(c,vec3(.0125,.0130,.0150),hair);
#endif
  vec3 r=reflect(vec3(0.,0.,-1.),n); float f=pow(1.-max(n.z,0.),5.), open=ao*(1.-deep*.85);
  vec3 sharp=room(r,mix(.34,.12,max(cloth,1.-mus))), wide=room(r,.55);
  float s1=mix(.026+.42*f,.010+.14*f,cloth), s2=mix(.018+.18*f,.022+.26*f,cloth); s1*=mix(.75,1.,lit);
#ifdef HER
  s1=mix(s1,.020+.22*f,hair); s2=mix(s2,.034+.20*f,hair);
#endif
  vec3 o=c*falls(n)*mix(ao*ao,ao,.35)+(sharp*s1+wide*s2)*open;
  o+=lime*lit*(1.-deep)*.05*T.y;
  o*=1.05; float m=max(o.r,max(o.g,o.b)); if(m>.62) o=mix(o*((.62+.38*(1.-exp(-(m-.62)/.38)))/m),vec3(.62+.38*(1.-exp(-(m-.62)/.38))),smoothstep(1.1,3.2,m)*.6);
  gl_FragColor=vec4(pow(o,vec3(.4545)),1.);
}`;

/**
 * The two halves of the body are bent each for itself. Where one leg does something else than the other, the points of the middle line would part:
 * for these the two bones that differ, by the hip and by the collar, are taken half from either side.
 */
function shared(own: Float32Array, other: Float32Array): Float32Array {
  const to = new Float32Array(16);
  [22, 5].forEach((bone, n) => {
    const a = own.subarray(bone * 8, bone * 8 + 8),
      b = [1, -1, -1, 1, -1, 1, 1, -1].map((s, i) => other[bone * 8 + i] * s),
      same = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1;
    b.forEach((v, i) => (to[n * 8 + i] = (a[i] + v * same) / 2));
  });
  return to;
}
/** His size in balls, for what he takes away from the light on his weights and for what has to be in the picture. */
function balls(l: Half, r: Half): Ball[] {
  const out: Ball[] = [];
  for (const [h, s] of [[l.pts, 1], [r.pts, -1]] as const) {
    const ball = (p: V3, w: number) => out.push([p[0] * s, p[1], p[2], w]);
    ball(h.ankle, 0.55); ball(mid(h.ankle, h.toe), 0.55); ball(h.toe, 0.5); ball(mid(h.knee, h.ankle), 0.6); ball(h.knee, 0.7); ball(mid(h.hip, h.knee), 0.95);
    ball(h.wrist, 0.45); ball(h.grip, 0.45); ball(h.elbow, 0.5); ball(h.shoulder, 0.8);
  } // prettier-ignore
  const p = l.pts;
  out.push([...p.hips, 1.7], [...p.chest, 1.8], [...mid(p.hips, p.chest), 1.6], [...p.neck, 1.2], [...p.head, 0.95]);
  return out;
}
const reachOf = (puts: Put[]): Ball[] =>
  puts.flatMap((q) =>
    (REACH[q.mesh] ?? []).map(([x, y, z, r]): Ball => {
      const p = add(q.turn ? rotate(q.turn, [x, y, z]) : [x, y, z], q.at);
      return [...(q.side ? mirrored(p) : p), r];
    }),
  );
const moment = (m: Act, k: Key) => {
  const l = pose(k),
    r = k.other ? pose({ ...k, ...k.other }) : l;
  return { l, r, puts: putsOf(m, k, l, r) };
};
export const actOf = (name: string): Act => OWN[name] ?? MOTION[name];
export const long = (m: Act) => m.long ?? repMs(m);
const at = (m: Act, ms: number): Key => (m.at ? m.at(((ms % long(m)) + long(m)) % long(m)) : keyAt(m, ms));

/** How his body stops the sun: round limbs [from, thick, to], in the room, once he is turned by so many degrees and grown by so much. */
function limbsOf(l: Half, r: Half, puts: Put[], yaw: number, grow: number, x = 0): { limbs: number[][]; discs: number[][] } {
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)],
    to = ([px, py, pz]: V3): V3 => [(px * c + py * s) * grow + x, (-px * s + py * c) * grow, pz * grow],
    way = ([px, py, pz]: V3): V3 => [px * c + py * s, -px * s + py * c, pz],
    limbs: number[][] = [],
    discs: number[][] = [],
    put = (a: V3, b: V3, w: number) => limbs.push([...to(a), w * grow, ...to(b), 1]);
  const p = l.pts;
  put(p.hips, p.chest, 1.42);
  put(p.chest, mid(p.chest, p.neck, 0.72), 1.62);
  put(mid(p.neck, p.head, 0.5), mid(p.neck, p.head, 1.15), 0.82);
  for (const [h, m] of [[l.pts, (v: V3) => v], [r.pts, mirrored]] as const) {
    put(m(h.hip), m(h.knee), 0.82);
    put(m(h.knee), m(h.ankle), 0.52);
    put(m(h.ankle), m(h.toe), 0.42);
    put(m(h.shoulder), m(h.elbow), 0.5);
    put(m(h.elbow), m(h.wrist), 0.4);
    put(m(h.wrist), m(h.grip), 0.36);
  } // prettier-ignore
  for (const q of puts) {
    const o = (v: V3): V3 => { const w = add(q.turn ? rotate(q.turn, v) : v, q.at); return q.side ? mirrored(w) : w; }; // prettier-ignore
    if (q.mesh === 'barbell') {
      put(o([-8.5, 0, 0]), o([8.5, 0, 0]), 0.16);
      const u = q.turn ? rotate(q.turn, [1, 0, 0]) : ([1, 0, 0] as V3),
        w = way(q.side ? mirrored(u) : u);
      for (const e of [7.1, -7.1]) discs.push([...to(o([e, 0, 0])), 2.25 * grow, ...w, 0.3 * grow]);
    } else if (q.mesh === 'dumbbell') for (const e of [1, -1]) put(o([0.75 * e, 0, 0]), o([1.45 * e, 0, 0]), 0.62);
    else if (q.mesh === 'kettle') put(o([0, 0, -1.25]), o([0, 0, -1.3]), 0.95);
    else if (q.mesh === 'chair') {
      put(o([-1.2, 0, 4.3]), o([1.2, 0, 4.3]), 0.9);
      put(o([-1.7, 2.2, 7.9]), o([1.7, 2.2, 7.9]), 0.75);
      for (const e of [1.8, -1.8]) {
        put(o([e, -1.8, 0]), o([e, -1.75, 4.2]), 0.17);
        put(o([e, 1.9, 0]), o([e, 2.3, 8.8]), 0.17);
      }
    } else if (q.mesh === 'steel' || q.mesh === 'post' || q.mesh === 'cord') put(o([0, 0, 0]), o([0, 0, q.size?.[2] ?? 1]), (q.size?.[0] ?? 0.2) * 1.05);
  }
  return { limbs, discs };
}

/** Reads the numbers of one person beside the page, so that nothing on the screen waits; where that cannot start, in it. */
export async function readPerson(url: string, worker?: string): Promise<Skin> {
  const here = async () => {
    const f = (await (await fetch(url)).json()) as { body: string; bones: string },
      raw = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
    return readSkin(raw(f.bones), readBody(raw(f.body)));
  };
  if (!worker) return here();
  try {
    return await new Promise<Skin>((done, no) => {
      const w = new Worker(URL.createObjectURL(new Blob([worker], { type: 'text/javascript' })));
      w.onmessage = (e: MessageEvent<Skin | null>) => { w.terminate(); if (e.data) done(e.data); else no(new Error('body')); }; // prettier-ignore
      w.onerror = () => { w.terminate(); no(new Error('body')); }; // prettier-ignore
      w.postMessage(new URL(url, location.href).href);
    });
  } catch {
    return here();
  }
}

export class Athlete {
  ok = false;
  /** Whose body is on the chip: nothing is drawn before one is. */
  who: 'm' | 'f' | null = null;
  act: Act | null = null;
  yaw = 0;
  grow = 1;
  lit = new Float32Array(12);
  private gl: WebGLRenderingContext;
  private skin: Record<string, Prog | null> = {};
  private thing: Prog | null = null;
  private body: { points: WebGLBuffer; bones: WebGLBuffer; faces: WebGLBuffer; many: number } | null = null;
  private things = new Map<MeshName, { v: WebGLBuffer; f: WebGLBuffer; n: number }>();
  private room: Ball[] = [];
  private Q = [new Float32Array(BONES * 8), new Float32Array(BONES * 8)];

  constructor(readonly canvas: HTMLCanvasElement, keep = false) {
    const gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: keep }) as WebGLRenderingContext;
    this.gl = gl;
    if (!gl || !gl.getExtension('OES_element_index_uint') || !gl.getExtension('OES_standard_derivatives')) return;
    const at = ['p', 'n', 'k', 'a', 'c', 'bi', 'bw'];
    this.skin = { m: this.program(MAN, SKIN, at), f: this.program(MAN, `#define HER\n${SKIN}`, at) };
    this.thing = this.program(THING, THINGF, ['p', 'n', 'k']);
    this.ok = !!(this.skin.m && this.skin.f && this.thing);
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0, 0, 0, 0);
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.ok = false; }); // prettier-ignore
  }
  private program(vert: string, frag: string, names: string[]): Prog | null {
    const gl = this.gl,
      pr = gl.createProgram()!;
    for (const [t, s] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
      const h = gl.createShader(t)!;
      gl.shaderSource(h, s);
      gl.compileShader(h);
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) { if (!gl.isContextLost()) console.error(gl.getShaderInfoLog(h)); return null; }
      gl.attachShader(pr, h);
    } // prettier-ignore
    names.forEach((a, i) => gl.bindAttribLocation(pr, i, a));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
    const seen = new Map<string, WebGLUniformLocation | null>();
    return { pr, u: (n) => (seen.has(n) ? seen.get(n)! : (seen.set(n, gl.getUniformLocation(pr, n)), seen.get(n)!)) };
  }
  private buffer(t: number, d: BufferSource) {
    const b = this.gl.createBuffer()!;
    this.gl.bindBuffer(t, b);
    this.gl.bufferData(t, d, this.gl.STATIC_DRAW);
    return b;
  }
  /** Another body. */
  wear(who: 'm' | 'f', s: Skin) {
    const gl = this.gl;
    if (this.body) for (const b of [this.body.points, this.body.bones, this.body.faces]) gl.deleteBuffer(b);
    this.body = { points: this.buffer(gl.ARRAY_BUFFER, s.points), bones: this.buffer(gl.ARRAY_BUFFER, s.bones), faces: this.buffer(gl.ELEMENT_ARRAY_BUFFER, s.faces), many: s.faces.byteLength / 4 };
    this.who = who;
    become(who === 'f');
  }
  /** Another exercise, and how brightly each muscle shines: chest, back, shoulders, biceps, triceps, thighs, hamstrings, hips, calves, core. */
  show(name: string, lit: number[] = [], yaw?: number) {
    const m = actOf(name);
    this.act = m;
    this.lit = new Float32Array(12).map((_, i) => lit[i] ?? 0);
    this.yaw = yaw ?? m.yaw;
    this.room = [];
    const n = m.still ? 1 : 12;
    for (let i = 0; i < n; i++) {
      const { l, r, puts } = moment(m, at(m, (i / n) * long(m)));
      for (const t of TIPS) this.room.push([...l.bones[t].p, 0.55], [...mirrored(r.bones[t].p), 0.55]);
      for (const p of [l.pts.ankle, l.pts.toe, mirrored(r.pts.ankle), mirrored(r.pts.toe)]) this.room.push([...p, Math.max(0.3, Math.min(0.8, p[2]))]);
      this.room.push(...balls(l, r).filter((b) => b[2] > 1), ...reachOf(puts));
    }
    return m;
  }
  /** What he reaches in a whole rep, seen from this side: left, right, down and up from where he stands, in decimetres of the picture. */
  reach(pitch: number, away: number, yaw = this.yaw): [number, number, number, number] {
    const a = rad(-yaw),
      [s, c, ps, pc] = [Math.sin(a), Math.cos(a), Math.sin(rad(pitch)), Math.cos(rad(pitch))],
      out: [number, number, number, number] = [1e9, -1e9, 1e9, -1e9];
    for (const [bx, by, bz, br] of this.room) {
      const [x, y, z, r] = [bx, by, bz, br].map((v) => v * this.grow),
        q = x * s - y * c,
        w = 1 - (z * ps + q * pc) / away,
        u = (x * c + y * s) / w,
        v = (z * pc - q * ps) / w;
      out[0] = Math.min(out[0], u - r / w);
      out[1] = Math.max(out[1], u + r / w);
      out[2] = Math.min(out[2], v - r / w);
      out[3] = Math.max(out[3], v + r / w);
    }
    return out;
  }
  /** What keeps the sun from the room at this moment. */
  shade(ms: number, x = 0) {
    if (!this.act) return { limbs: [], discs: [] };
    const { l, r, puts } = moment(this.act, at(this.act, ms));
    return limbsOf(l, r, puts, rad(-this.yaw), this.grow, x);
  }
  /** One picture. The canvas shows a part of the stage: its left and top edge there, and how many of its pixels one of the stage is. */
  draw(ms: number, cam: Cam, light: Light, left: number, top: number, px: number) {
    const { gl, act, body, who } = this,
      [W, H] = [this.canvas.width, this.canvas.height];
    if (!this.ok || !act || !body || !who || !W || !H) return;
    const { l, r, puts } = moment(act, at(act, ms)),
      yaw = rad(-this.yaw),
      [s, c, ps, pc] = [Math.sin(yaw), Math.cos(yaw), Math.sin(rad(cam.pitch)), Math.cos(rad(cam.pitch))],
      sun = light.sun;
    gl.viewport(0, 0, W, H);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const common = (g: Prog) => {
      gl.useProgram(g.pr);
      gl.uniform1f(g.u('away'), cam.away);
      gl.uniform1f(g.u('grow'), this.grow);
      gl.uniform4f(g.u('turn'), s, c, ps, pc);
      gl.uniform2f(g.u('fit'), (2 * cam.s * px) / W, (2 * cam.s * px) / H);
      gl.uniform2f(g.u('off'), (2 * (cam.x - left) * px) / W - 1, 1 - (2 * (cam.y - top) * px) / H);
      gl.uniform3f(g.u('sunAt'), sun[0], sun[1] * ps + sun[2] * pc, -sun[1] * pc + sun[2] * ps);
      gl.uniform3fv(g.u('beam'), light.beam);
      gl.uniform3fv(g.u('wall'), light.wall);
      gl.uniform3fv(g.u('ground'), light.floor);
      gl.uniform3fv(g.u('patch_'), light.patch);
    };
    const on = (n: number) => { for (let i = 0; i < 7; i++) if (i < n) gl.enableVertexAttribArray(i); else gl.disableVertexAttribArray(i); }; // prettier-ignore
    if (puts.length) {
      const g = this.thing!,
        him = balls(l, r);
      common(g);
      gl.disable(gl.CULL_FACE);
      on(3);
      gl.uniform4fv(g.u('S[0]'), new Float32Array(BALLS * 4).map((_, i) => him[i >> 2]?.[i & 3] ?? 0));
      for (const q of puts) {
        let t = this.things.get(q.mesh);
        if (!t) {
          const m = meshOf(q.mesh);
          t = { v: this.buffer(gl.ARRAY_BUFFER, new Float32Array(m.v)), f: this.buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(m.f)), n: m.f.length };
          this.things.set(q.mesh, t);
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, t.v);
        for (const [i, n, o] of [[0, 3, 0], [1, 3, 12], [2, 1, 24]] as const) gl.vertexAttribPointer(i, n, gl.FLOAT, false, 28, o); // prettier-ignore
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, t.f);
        gl.uniform4fv(g.u('rq'), q.turn ?? [0, 0, 0, 1]);
        gl.uniform3fv(g.u('at'), q.at);
        gl.uniform3fv(g.u('size'), q.size ?? [1, 1, 1]);
        gl.uniform1f(g.u('side'), q.side ?? 1);
        gl.drawElements(gl.TRIANGLES, t.n, gl.UNSIGNED_INT, 0);
      }
    }
    const g = this.skin[who]!;
    common(g);
    gl.enable(gl.CULL_FACE);
    on(7);
    gl.bindBuffer(gl.ARRAY_BUFFER, body.points);
    for (const [i, n, t, o] of [[0, 3, gl.SHORT, 0], [1, 3, gl.SHORT, 8], [3, 2, gl.UNSIGNED_BYTE, 14], [4, 2, gl.SHORT, 16]] as const) gl.vertexAttribPointer(i, n, t, true, SIZE, o); // prettier-ignore
    gl.vertexAttribPointer(2, 2, gl.UNSIGNED_BYTE, false, SIZE, 6);
    gl.bindBuffer(gl.ARRAY_BUFFER, body.bones);
    gl.vertexAttribPointer(5, 4, gl.UNSIGNED_BYTE, false, 8, 0);
    gl.vertexAttribPointer(6, 4, gl.UNSIGNED_BYTE, true, 8, 4);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, body.faces);
    const bright = act.at ? 1 : effort(act as Motion, ms % long(act));
    gl.uniform1fv(g.u('L[0]'), this.lit.map((v) => v * bright)); // prettier-ignore
    const [his, other] = [l, r].map((h, i) => duals(h.bones, this.Q[i]));
    for (const one of [1, -1]) {
      gl.uniform4fv(g.u('Q[0]'), one > 0 ? his : other);
      gl.uniform4fv(g.u('M[0]'), one > 0 ? shared(his, other) : shared(other, his));
      gl.uniform1f(g.u('side'), one);
      gl.frontFace(one > 0 ? gl.CCW : gl.CW);
      gl.drawElements(gl.TRIANGLES, body.many, gl.UNSIGNED_INT, 0);
    }
  }
}

/** Where somebody stops the sun who only stands there, for a picture that is not alive. */
export function standing(woman: boolean, yaw: number, x: number, act = 'stand') {
  become(woman);
  const m = actOf(act),
    { l, r, puts } = moment(m, at(m, 0));
  return limbsOf(l, r, puts, rad(-yaw), 1, x);
}
export { become, mul };
