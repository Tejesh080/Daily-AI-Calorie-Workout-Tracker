// The owner's 3D man doing an exercise (owner, 28 December 2026: "yes, build it with my 3D man"). His body is the light one of "Muscles this
// week"; the graphics chip bends it by the 26 bones of src/moves/bones.ts, in the same dark studio. In a workout he stands on the page
// itself (studio(false)): nothing is drawn behind him but his shadow, a soft one at his feet and one thrown onto the page as onto a wall. Only the light body moves: across a phone its
// triangles are three pixels wide, and fibres and weave are worked out for each pixel, so the fine one would add nothing that can be seen.
// Loaded with import(), draws only when asked to, and gives everything back with end(). When he moves and when he stops: src/views/moveman.ts.
import { SIZE } from '../body.worker';
import { FRAG, LIGHT, readHer, readMan } from '../studio';
import { BONES, her, add, duals, mid, mul, pose, rad, rotate, type Half, type Key, type V3 } from './bones';
import { effort, keyAt, repAt, repMs, setAt, setMs, type Motion } from './play';
import { BLOBS, REACH, meshOf, putsOf, type MeshName, type Put } from './props';

/** The last bone of each finger and of the thumb. */
const TIPS = [12, 14, 16, 18, 21];
/** Balls that stand for him where only his size counts: 13 for each half. */
const BALLS = 26;
const CAM = `
uniform vec4 turn; uniform vec3 eye; uniform vec2 fit; uniform float away; uniform vec3 roll; uniform vec4 wall; varying vec3 N, P;
vec3 cam(vec3 v){ vec3 q=vec3(v.x*turn.y+v.y*turn.x, v.z, v.x*turn.x-v.y*turn.y); return vec3(q.x, q.y*turn.w-q.z*turn.z, q.y*turn.z+q.z*turn.w); }
/** The whole of him tipped to his side, around a line along the floor. */
vec3 tip(vec3 v){ return vec3(v.x*roll.x+v.z*roll.y, v.y, v.z*roll.x-v.x*roll.y+roll.z); }
/** With wall.w, pressed flat onto the wall wall.z behind his middle, thrown from there by wall.xy for each unit before it. */
void put(){ if(wall.w>0.) P=vec3(P.xy+wall.xy*max(P.z+wall.z,0.),-wall.z); float w=1.-P.z/away; gl_Position=vec4(P.x*fit.x,P.y*fit.y,-P.z*.02*w,w); }`;
const MAN = `
attribute vec3 p; attribute vec3 n; attribute vec2 k; attribute vec2 a; attribute vec2 c; attribute vec4 bi; attribute vec4 bw;
uniform float side, L[12]; uniform vec4 Q[${BONES * 2}]; varying vec4 V, T; varying vec2 C;${CAM}
void main(){
  float under=step(31.5,k.x), fresh=step(15.5,k.x)*(1.-under), g=k.x-16.*fresh-32.*under, l=0.; for(int i=0;i<10;i++) if(abs(float(i)-g)<.5) l=L[i];
  vec4 r=vec4(0.), d=vec4(0.), r0=Q[int(bi.x)*2];
  for(int i=0;i<4;i++){
    float w=i==0?bw.x:i==1?bw.y:i==2?bw.z:bw.w; if(w<=0.) continue;
    int j=int(i==0?bi.x:i==1?bi.y:i==2?bi.z:bi.w)*2; vec4 x=Q[j]; w*=dot(x,r0)<0.?-1.:1.; r+=x*w; d+=Q[j+1]*w;
  }
  float m=1./length(r); r*=m; d*=m;
  vec3 q=p*21.8444667; q+=2.*cross(r.xyz,cross(r.xyz,q)+r.w*q); q+=2.*(r.w*d.xyz-d.w*r.xyz+cross(r.xyz,d.xyz));
  vec3 u=n+2.*cross(r.xyz,cross(r.xyz,n)+r.w*n);
  if(p.x<.00002) q.x=u.x=0.; // the middle line stays one line, whatever each half does
  q.x*=side; u.x*=side; P=cam(tip(q)-eye); N=cam(tip(u)); V=vec4(l,k.y/254.*.4,a); C=c*vec2(32.767,327.67);
  T=vec4(max(under,abs(g-11.)<.5?1.:0.),1.-fresh*min((k.y-200.)/4.,1.),g<9.5?1.-under:0.,abs(g-12.)<.5?1.:0.); put();
}`;
const THING = `
attribute vec3 p; attribute vec3 n; attribute float k; uniform vec4 rq; uniform vec3 at, size; uniform float side; varying float K; varying vec3 W;${CAM}
vec3 rot(vec3 v){ return v+2.*cross(rq.xyz,cross(rq.xyz,v)+rq.w*v); }
void main(){ vec3 q=rot(p*size)+at, u=rot(n/size); q.x*=side; u.x*=side; W=q; P=cam(q-eye); N=cam(u); K=k; put(); }`;
/** How much of the light from above a ball keeps from a place under or beside it. */
const DIM = `float dim(vec3 w, vec4 s, float up){ vec2 d=w.xy-s.xy; float h=max(s.z-w.z-s.w*.6,0.)+.12, r2=s.w*s.w, a=r2/(r2+h*h*1.2+dot(d,d)*1.15); return 1.-up*a*a/(1.+h*.35); }`;
const THINGF = `
#extension GL_OES_standard_derivatives : enable
precision highp float; varying vec3 N, P, W; varying float K; uniform vec4 S[${BALLS}];
${LIGHT}${DIM}
void main(){
  vec3 n=normalize(N), r=reflect(vec3(0.,0.,-1.),n); float f=pow(1.-max(n.z,0.),5.), steel=step(.5,K)*step(K,1.5), lime=step(1.5,K)*step(K,2.5), hide=step(2.5,K)*step(K,3.5), paint=step(3.5,K)*step(K,4.5), latex=step(4.5,K);
  vec3 c=vec3(.018,.019,.021)*(1.-steel-lime-hide-paint-latex)+steel*vec3(.20,.205,.21)+lime*vec3(.26,.46,.012)+hide*vec3(.030,.031,.034)+paint*vec3(.030,.032,.036)+latex*vec3(.36,.26,.15);
  float o=1.; for(int i=0;i<${BALLS};i++) if(S[i].w>0.&&S[i].z>W.z-.4) o*=dim(W,S[i],.62); o=mix(1.,o,1.-.6*steel);
  vec3 dif=vec3(.13,.14,.155)*(.6+.4*n.y)+vec3(1.62,1.59,1.52)*soft(dot(n,vec3(-.52,.60,.61)),.45)+vec3(.34)*soft(dot(n,vec3(.84,.16,.52)),.5)+vec3(.95)*soft(dot(n,vec3(.74,.30,-.60)),.1);
  float blur=mix(mix(.5,.18,steel),.34,paint), much=steel*(.42+.5*f)+(1.-steel)*(.03+.25*f)+paint*.02;
  vec3 q=c*dif*mix(1.,.55,steel)+room(r,blur)*much; q*=o; q=q/(1.+.35*q); gl_FragColor=vec4(pow(q,vec3(.4545)),1.);
}`;
/** The floor: a grid, finer in the middle, with the shadow worked out at its corners. */
const GRID = 72,
  WIDE = 15,
  SHADES = 44;
const FLOOR = `
attribute vec3 p; uniform vec4 S[${SHADES}]; uniform vec2 mid; varying vec2 F; varying float O;${CAM}${DIM}
void main(){ vec3 q=vec3(p.xy+mid,0.); F=p.xy; float o=1.; for(int i=0;i<${SHADES};i++) if(S[i].w>0.) o*=dim(q,S[i],.62); O=o; N=vec3(0.); P=cam(q-eye); put(); }`;
const FLOORF = `
precision highp float; varying vec2 F; varying float O; uniform float lit;
void main(){ float pool=1.-smoothstep(3.,13.,length(F)); vec3 c=vec3(.175,.18,.185)*pool*.62*O*lit; gl_FragColor=vec4(c,mix((1.-O)*pool*.75,max((1.-O)*pool*.9,pool*.55),lit)); }`;
/** The shadow on the wall: how far down and to the right it is thrown, how far behind his middle the wall is, and how dark it is. */
const WALL = [0.62, -0.12, 6] as const,
  DARK = 0.34;
/** He and his things as one flat shape, into a small picture. */
const FLAT = `precision mediump float; void main(){ gl_FragColor=vec4(0.,0.,0.,1.); }`;
/** That picture over the whole canvas: soft, and gone before it reaches an edge, so that it never ends in a straight line. */
const CAST = `attribute vec2 p; varying vec2 U; void main(){ U=p*.5+.5; gl_Position=vec4(p,0.,1.); }`;
const CASTF = `
precision mediump float; uniform sampler2D map; uniform vec2 px; varying vec2 U;
float at(float x, float y){ return texture2D(map,U+vec2(x,y)*px).a; }
void main(){
  float a=at(0.,0.)*4.+(at(1.,1.)+at(-1.,1.)+at(1.,-1.)+at(-1.,-1.))*2.+(at(2.4,0.)+at(-2.4,0.)+at(0.,2.4)+at(0.,-2.4))*1.5+at(2.,2.)+at(-2.,2.)+at(2.,-2.)+at(-2.,-2.);
  vec2 e=smoothstep(0.,.08,U)*smoothstep(0.,.08,1.-U);
  gl_FragColor=vec4(0.,0.,0.,a/22.*e.x*e.y*${DARK});
}`;

export interface Man {
  canvas: HTMLCanvasElement;
  /** Another exercise, and how brightly each muscle shines (in the order of GROUPS, 0 to 1). Gives how long he needs for so many reps, ms. */
  show(m: Motion, lit: number[], reps?: number): number;
  /** One picture, at a moment of that. */
  draw(ms: number): void;
  /** Turns him, in degrees from where the exercise is looked at. */
  turn(by: number): void;
  /** So many times as large, 1 to CLOSEST: to the part of him that works; or, with a place of the picture (-1 to 1, from its middle to the right and
      up), so that what is there stays there, moved on by so much. */
  close(z: number, at?: [number, number], by?: [number, number]): void;
  near(): number;
  /** How much of a picture that is wider than high he may use: 0 as in a square, 1 all of it. */
  spread(u: number): void;
  yaw(): number;
  /** The picture in pixels of the screen, and how many of them at its right are under the buttons: what is long ends before those. */
  size(w: number, h: number, keep?: number): void;
  /** In his dark studio with its lit floor, or on the page itself. */
  studio(on: boolean): void;
  /** The shadow on the wall behind him: not for a small picture, nor on a phone that is slow with him. */
  shadow(on: boolean): void;
  end(): void;
}

/** The closest he comes: a little closer is what the owner asked for (29 December 2026), and nearer than this he is only skin. */
export const CLOSEST = 2.2;
/** The pixels for one unit of his world, so that everything he reaches fits: `half` to either side of the middle, `tall` up and down. */
export const scaleOf = (W: number, H: number, half: number, tall: number, spread = 1, keep = 0) => Math.min(Math.min(W, H + Math.max(0, W - keep - H) * spread) / 2 / half, H / 2 / tall) * 0.97;
/** How far his middle goes to the left, so that what reaches `half` pixels to the right ends before the buttons. */
export const asideOf = (W: number, half: number, keep: number) => (keep ? Math.max(0, half + keep - W / 2) : 0);
type V2 = [number, number];
type Prog = { pr: WebGLProgram; u: (n: string) => WebGLUniformLocation | null };
type Ball = [x: number, y: number, z: number, r: number];
const mirrored = ([x, y, z]: V3): V3 => [-x, y, z];

/** Between which two joints each muscle lies, in the order of GROUPS, and how far from the first. */
const LIES: [keyof Half['pts'], keyof Half['pts'], number][] = [
  ['neck', 'hips', 0.3], ['neck', 'hips', 0.35], ['shoulder', 'shoulder', 0], ['shoulder', 'elbow', 0.5], ['shoulder', 'elbow', 0.5],
  ['hip', 'knee', 0.5], ['hip', 'knee', 0.5], ['hip', 'hip', 0], ['knee', 'ankle', 0.4], ['neck', 'hips', 0.65],
]; // prettier-ignore
/** The middle of the muscles that work, over the two poses of a rep. */
function working(m: Motion, levels: number[]): V3 {
  let [sum, all]: [V3, number] = [[0, 0, 0], 0];
  for (const k of m.keys.slice(0, 2))
    for (const [h, s] of [[pose(k), 1], [pose({ ...k, ...k.other }), -1]] as const)
      LIES.forEach(([a, b, t], i) => {
        const [x, y, z] = mid(h.pts[a], h.pts[b], t);
        sum = add(sum, mul([x * s, y, z], levels[i] ?? 0));
        all += levels[i] ?? 0;
      });
  return mul(sum, 1 / (all || 1));
}

/** His size in balls, first the left half, then the right one. */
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
const blobs = (puts: Put[], all: typeof REACH = BLOBS): Ball[] =>
  puts.flatMap((q) =>
    (all[q.mesh] ?? BLOBS[q.mesh] ?? []).map(([x, y, z, r]): Ball => {
      const p = add(q.turn ? rotate(q.turn, [x, y, z]) : [x, y, z], q.at);
      return [...(q.side ? mirrored(p) : p), r];
    }),
  );

/** Null when this phone cannot draw him. */
export async function makeMan(lost: () => void): Promise<Man | null> {
  const canvas = document.createElement('canvas'),
    gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'low-power' });
  if (!gl || !gl.getExtension('OES_element_index_uint') || !gl.getExtension('OES_standard_derivatives')) return null;
  const program = (vert: string, frag: string, at: string[]): Prog | null => {
    const pr = gl.createProgram()!;
    for (const [t, s] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
      const h = gl.createShader(t)!;
      gl.shaderSource(h, s);
      gl.compileShader(h);
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) { if (import.meta.env.DEV) console.error(gl.getShaderInfoLog(h)); return null; }
      gl.attachShader(pr, h);
    } // prettier-ignore
    at.forEach((a, i) => gl.bindAttribLocation(pr, i, a));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
    const seen = new Map<string, WebGLUniformLocation | null>();
    return { pr, u: (n) => (seen.has(n) ? seen.get(n)! : (seen.set(n, gl.getUniformLocation(pr, n)), seen.get(n)!)) };
  };
  const skin = program(MAN, `#define MAN\n${her ? '#define HER\n' : ''}` + FRAG, ['p', 'n', 'k', 'a', 'c', 'bi', 'bw']),
    thing = program(THING, THINGF, ['p', 'n', 'k']),
    floor = program(FLOOR, FLOORF, ['p']);
  if (!skin || !thing || !floor) return null;
  // Without these three he has no shadow on the wall, and everything else is the same.
  const flatSkin = program(MAN, FLAT, ['p', 'n', 'k', 'a', 'c', 'bi', 'bw']),
    flatThing = program(THING, FLAT, ['p', 'n', 'k']),
    cast = program(CAST, CASTF, ['p']);

  const buffer = (t: number, d: BufferSource) => { const b = gl.createBuffer()!; gl.bindBuffer(t, b); gl.bufferData(t, d, gl.STATIC_DRAW); return b; }; // prettier-ignore
  const body = await (her ? readHer() : readMan()),
    points = buffer(gl.ARRAY_BUFFER, body.points),
    bones = buffer(gl.ARRAY_BUFFER, body.bones),
    faces = buffer(gl.ELEMENT_ARRAY_BUFFER, body.faces),
    many = body.faces.byteLength / 4;
  const things = new Map<MeshName, { v: WebGLBuffer; f: WebGLBuffer; n: number }>();
  const get = (k: MeshName) => {
    const had = things.get(k);
    if (had) return had;
    const m = meshOf(k),
      one = { v: buffer(gl.ARRAY_BUFFER, new Float32Array(m.v)), f: buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(m.f)), n: m.f.length };
    things.set(k, one);
    return one;
  };
  const line = Array.from({ length: GRID + 1 }, (_, i) => ((t) => WIDE * (0.45 * t + 0.55 * t ** 3))((i / GRID) * 2 - 1)),
    ground = buffer(gl.ARRAY_BUFFER, new Float32Array(line.flatMap((y) => line.flatMap((x) => [x, y, 0])))),
    cells = buffer(
      gl.ELEMENT_ARRAY_BUFFER,
      new Uint32Array(Array.from({ length: GRID * GRID }, (_, i) => ((q) => [q, q + 1, q + GRID + 1, q + GRID + 1, q + 1, q + GRID + 2])(Math.floor(i / GRID) * (GRID + 1) + (i % GRID))).flat()),
    );
  const sheet = buffer(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
  let small: { f: WebGLFramebuffer; t: WebGLTexture; w: number; h: number } | null = null,
    none = !flatSkin || !flatThing || !cast,
    shaded = true,
    studio = true;
  const drop = () => {
    if (small) {
      gl.deleteFramebuffer(small.f);
      gl.deleteTexture(small.t);
    }
    small = null;
  };
  /** The small picture of the shadow: a quarter of the canvas, no more than 256 px high. */
  const shade = (W: number, H: number) => {
    const h = Math.max(1, Math.min(256, Math.round(H / 4))),
      w = Math.max(1, Math.round((W * h) / H));
    if (none || (small && small.w === w && small.h === h)) return;
    drop();
    const f = gl.createFramebuffer(),
      t = gl.createTexture();
    if (!f || !t) return void (none = true);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); // prettier-ignore
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    small = { f, t, w, h };
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      drop();
      none = true;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  };
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0, 0, 0, 0);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  let motion: Motion | null = null,
    lit = new Float32Array(12),
    reps = 1, // reps in a set
    by = 0,
    near = 1,
    spread = 1,
    keep = 0,
    aside = 0, // how far to the left of the middle he stands
    part: V3 = [0, 0, 9], // what he comes closer with: the part that works
    seen: V2 = [0, 0], // where that is in the picture
    pan: V2 = [0, 0], // and how far from there the person moved it
    over = false,
    room: Ball[] = [], // everything he and his things reach in a rep
    eye: V3 = [0, 0, 9];
  const Q = new Float32Array(BONES * 8);
  const moment = (m: Motion, k: Key) => {
    const l = pose(k),
      r = k.other ? pose({ ...k, ...k.other }) : l;
    return { k, l, r, puts: putsOf(m, k, l, r) };
  };
  const tilt = () => rad(motion?.roll?.[0] ?? 0),
    lift = () => motion?.roll?.[1] ?? 0;
  const tipped = ([x, y, z, r]: Ball): Ball => [x * Math.cos(tilt()) + z * Math.sin(tilt()), y, z * Math.cos(tilt()) - x * Math.sin(tilt()) + lift(), r];
  const attributes = (n: number) => { for (let i = 0; i < 7; i++) if (i < n) gl.enableVertexAttribArray(i); else gl.disableVertexAttribArray(i); }; // prettier-ignore

  /** The middle of what is shown, of the whole picture (-1 to 1). */
  const middle = (): V2 => {
    const edge = 1 - 1 / near;
    return [0, 1].map((i) => Math.max(-edge, Math.min(edge, seen[i] + pan[i]))) as V2;
  };

  const man: Man = {
    canvas,
    show(m, levels, n = 1) {
      motion = m;
      reps = n;
      lit = new Float32Array(12);
      levels.forEach((v, i) => (lit[i] = v));
      by = 0;
      [near, pan] = [1, [0, 0]];
      part = tipped([...working(m, levels), 0]).slice(0, 3) as V3;
      room = [];
      for (const key of [...Array.from({ length: 12 }, (_, i) => keyAt(m, (i / 12) * repMs(m))), ...(m.take ? [m.take.from, m.take.via] : [])]) {
        const { l, r, puts } = moment(m, key);
        // The tips of the fingers, open or closed, and a foot in the air: standing, the floor ends it.
        for (const i of TIPS) room.push(tipped([...l.bones[i].p, 0.55]), tipped([...mirrored(r.bones[i].p), 0.55]));
        for (const p of [l.pts.ankle, l.pts.toe, mirrored(r.pts.ankle), mirrored(r.pts.toe)]) room.push(tipped([...p, Math.max(0.5, Math.min(0.8, p[2]))]));
        room.push(...balls(l, r).map(tipped).map(([x, y, z, w]): Ball => [x, y, z, w * 1.05]), ...blobs(puts, REACH));
      }
      room.push(...(m.room ?? []));
      const to = (i: number) => [Math.min(...room.map((b) => b[i] - b[3])), Math.max(...room.map((b) => b[i] + b[3]))],
        [x1, x2] = to(0),
        [y1, y2] = to(1),
        [z1, z2] = to(2);
      eye = [m.roll ? (x1 + x2) / 2 : 0, (y1 + y2) / 2, (z2 + (z1 < 2 ? -0.2 : z1)) / 2]; // from the floor up, unless he hangs
      return setMs(m, reps);
    },
    draw(ms) {
      const m = motion,
        W = canvas.width,
        H = canvas.height;
      if (!m || !W || !H || over) return;
      const { l, r, puts } = moment(m, setAt(m, ms, reps)),
        yaw = rad(-m.yaw - by),
        pitch = rad(m.pitch ?? 5),
        [s, c, ps, pc] = [Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch)];
      // As large as fits, from this side.
      let half = 1, tall = 1; // prettier-ignore
      const reach = Math.max(...room.map((b) => Math.hypot(b[0] - eye[0], b[1] - eye[1], b[2] - eye[2]) + b[3])),
        away = reach * 7;
      for (const [bx, y, z, w] of room) {
        const x = bx - eye[0],
          d = x * s - (y - eye[1]) * c,
          u = z - eye[2],
          near = 1 - (u * ps + d * pc) / away;
        half = Math.max(half, (Math.abs(x * c + (y - eye[1]) * s) + w) / near);
        tall = Math.max(tall, (Math.abs(u * pc - d * ps) + w) / near);
      }
      const scale = scaleOf(W, H, half, tall, spread, keep);
      aside = asideOf(W, half * scale, keep);
      // The picture is wider by as much on either side, so that it still reaches the edge at the right.
      const wide = W + 2 * aside,
        fit = [(2 * scale) / wide, (2 * scale) / H],
        place = ([px, py, pz]: V3): V2 => {
          const x = px - eye[0], y = py - eye[1], u = pz - eye[2], d = x * s - y * c, w = 1 - (u * ps + d * pc) / away; // prettier-ignore
          return [((x * c + y * s) * fit[0]) / w, ((u * pc - d * ps) * fit[1]) / w];
        };
      const common = (g: Prog, roll = 0, up = 0) => {
        gl.useProgram(g.pr);
        gl.uniform1f(g.u('away'), away);
        gl.uniform4f(g.u('turn'), s, c, ps, pc);
        gl.uniform3fv(g.u('eye'), eye);
        gl.uniform2fv(g.u('fit'), fit);
        gl.uniform3f(g.u('roll'), Math.cos(roll), Math.sin(roll), up);
      };
      const him = balls(l, r).map(tipped),
        spheres = (n: number, list: Ball[]) => new Float32Array(n * 4).map((_, i) => list[i >> 2]?.[i & 3] ?? 0);
      // Closer: the same picture, larger than the canvas and moved, so that nothing of him is worked out again. Never past its own edge.
      seen = place(part);
      const [cx, cy] = middle();
      const view = [W / 2 - aside - (wide / 2) * near * (1 + cx), (H / 2) * (1 - near * (1 + cy)), wide * near, H * near],
        look = (k = 1, down = k) => gl.viewport(Math.round(view[0] * k), Math.round(view[1] * down), Math.round(view[2] * k), Math.round(view[3] * down));
      const drawThings = (g: Prog) => {
        attributes(3);
        for (const q of puts) {
          const t = get(q.mesh);
          gl.bindBuffer(gl.ARRAY_BUFFER, t.v);
          for (const [i, n, o] of [[0, 3, 0], [1, 3, 12], [2, 1, 24]] as const) gl.vertexAttribPointer(i, n, gl.FLOAT, false, 28, o); // prettier-ignore
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, t.f);
          gl.uniform4fv(g.u('rq'), q.turn ?? [0, 0, 0, 1]);
          gl.uniform3fv(g.u('at'), q.at);
          gl.uniform3fv(g.u('size'), q.size ?? [1, 1, 1]);
          gl.uniform1f(g.u('side'), q.side ?? 1);
          gl.drawElements(gl.TRIANGLES, t.n, gl.UNSIGNED_INT, 0);
        }
      };
      const drawSkin = (g: Prog) => {
        attributes(7);
        gl.bindBuffer(gl.ARRAY_BUFFER, points);
        for (const [i, n, t, o] of [[0, 3, gl.SHORT, 0], [1, 3, gl.SHORT, 8], [3, 2, gl.UNSIGNED_BYTE, 14], [4, 2, gl.SHORT, 16]] as const) gl.vertexAttribPointer(i, n, t, true, SIZE, o); // prettier-ignore
        gl.vertexAttribPointer(2, 2, gl.UNSIGNED_BYTE, false, SIZE, 6);
        gl.bindBuffer(gl.ARRAY_BUFFER, bones);
        gl.vertexAttribPointer(5, 4, gl.UNSIGNED_BYTE, false, 8, 0);
        gl.vertexAttribPointer(6, 4, gl.UNSIGNED_BYTE, true, 8, 4);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, faces);
        for (const one of [1, -1]) {
          gl.uniform4fv(g.u('Q[0]'), duals((one > 0 ? l : r).bones, Q));
          gl.uniform1f(g.u('side'), one);
          gl.frontFace(one > 0 ? gl.CCW : gl.CW);
          gl.drawElements(gl.TRIANGLES, many, gl.UNSIGNED_INT, 0);
        }
      };

      // First the shadow on the wall: he and his things once more, flat and small, then that soft over the whole canvas. Under everything else.
      const wall = shaded && !studio ? small : null;
      if (wall) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, wall.f);
        gl.viewport(0, 0, wall.w, wall.h);
        gl.clear(gl.COLOR_BUFFER_BIT);
        look(wall.w / W, wall.h / H);
        gl.disable(gl.CULL_FACE);
        for (const [g, roll, up, paint] of [[flatThing!, 0, 0, drawThings], [flatSkin!, tilt(), lift(), drawSkin]] as const) {
          common(g, roll, up);
          gl.uniform4f(g.u('wall'), ...WALL, 1);
          paint(g);
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
      gl.viewport(0, 0, W, H);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.CULL_FACE);
      gl.depthMask(false);
      gl.enable(gl.BLEND);
      attributes(1);
      if (wall) {
        gl.useProgram(cast!.pr);
        gl.bindTexture(gl.TEXTURE_2D, wall.t);
        gl.uniform2f(cast!.u('px'), (0.007 * H) / W, 0.007);
        gl.bindBuffer(gl.ARRAY_BUFFER, sheet);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
        gl.disable(gl.DEPTH_TEST);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.enable(gl.DEPTH_TEST);
      }
      look();

      common(floor);
      gl.uniform1f(floor.u('lit'), studio ? 1 : 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, ground);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, cells);
      gl.uniform4fv(floor.u('S[0]'), spheres(SHADES, [...him, ...blobs(puts)]));
      gl.uniform2f(floor.u('mid'), eye[0], eye[1]);
      gl.drawElements(gl.TRIANGLES, GRID * GRID * 6, gl.UNSIGNED_INT, 0);
      gl.depthMask(true);
      gl.disable(gl.BLEND);

      if (puts.length) {
        common(thing);
        gl.uniform4fv(thing.u('S[0]'), spheres(BALLS, him));
        drawThings(thing);
      }

      common(skin, tilt(), lift());
      gl.enable(gl.CULL_FACE);
      const bright = effort(m, repAt(m, ms, reps));
      gl.uniform1fv(skin.u('L[0]'), lit.map((v) => v * bright)); // prettier-ignore
      gl.uniform1f(skin.u('dim'), 0);
      drawSkin(skin);
    },
    turn: (d) => void (by += d),
    yaw: () => by,
    close(z, on, [mx, dy] = [0, 0]) {
      const [cx, cy] = middle(),
        was = near,
        wide = canvas.width + 2 * aside,
        // Where that is in the picture, which reaches past the canvas when he stands aside.
        at = on && [(on[0] * canvas.width + 2 * aside) / wide, on[1]],
        dx = (mx * canvas.width) / wide;
      near = Math.max(1, Math.min(CLOSEST, z));
      if (at) pan = [cx + at[0] / was - (at[0] + dx) / near - seen[0], cy + at[1] / was - (at[1] + dy) / near - seen[1]];
      else if (was === 1) pan = [0, 0];
    },
    near: () => near,
    spread: (u) => void (spread = u),
    size(w, h, under = 0) {
      keep = under;
      if (w !== canvas.width || h !== canvas.height) [canvas.width, canvas.height] = [w, h];
      shade(w, h);
    },
    shadow: (on) => void (shaded = on),
    studio: (on) => void (studio = on),
    end() {
      over = true;
      drop();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      canvas.remove();
    },
  };
  canvas.addEventListener('webglcontextlost', () => {
    if (over) return;
    man.end();
    lost();
  });
  return man;
}
