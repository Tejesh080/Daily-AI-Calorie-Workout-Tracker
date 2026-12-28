// The body of "Muscles this week" on Train, in real 3D (owner, 28 December 2026: "it doesn't have any 3d motion or anything it feels useless and
// also they are hard to identify the body parts"). The model is the owner's own, from Tripo; scripts/muscles_3d cuts it into its muscles.
// Drawn by a few lines of WebGL and no library. Loaded with import() once the card is near, drawn only while something moves, and let go
// when Train is left, so that the rest of the app does not notice it.
import { reduced } from './motion';
import { SIZE, readFiles, type BodyHalf, type Skin } from './body.worker';

const FILES: Record<string, string> = import.meta.glob('./objects/*.bin', { eager: true, query: '?url', import: 'default' });
/** Where the camera stands: the turn (0 is the front, in degrees), from above, the height it looks at and how much it sees, in decimetres. */
export interface Eye { yaw: number; pitch: number; z: number; span: number }
export const WHOLE: Eye = { yaw: 0, pitch: 3, z: 8.72, span: 18.6 };
/** In the order of GROUPS (src/muscles.ts). */
export const CLOSE: Eye[] = [
  [14, 4, 13, 6.6], [180, 4, 12.7, 8], [28, 8, 13.4, 7], [12, 4, 12, 7.6], [164, 4, 12.2, 7.6],
  [12, 3, 6.9, 7], [172, 3, 6.6, 7], [158, 5, 8.5, 6], [168, 3, 3.6, 6.6], [12, 4, 11, 6.4],
].map(([yaw, pitch, z, span]) => ({ yaw, pitch, z, span })); // prettier-ignore

const VERT = `
attribute vec3 p; attribute vec3 n; attribute vec2 k; attribute vec2 a; attribute vec2 c;
uniform float side, away, pulse, L[12], pick; uniform vec4 turn; uniform vec3 eye; uniform vec2 fit;
varying vec3 N, P; varying vec4 V, T; varying vec2 C;
vec3 cam(vec3 v){ vec3 q=vec3(v.x*turn.y+v.y*turn.x, v.z, v.x*turn.x-v.y*turn.y); return vec3(q.x, q.y*turn.w-q.z*turn.z, q.y*turn.z+q.z*turn.w); }
void main(){
  float g=k.x, l=0.; for(int i=0;i<10;i++) if(abs(float(i)-g)<.5) l=L[i];
  float me=abs(g-pick)<.5?1.:0., e=k.y/254.*.4;
  vec3 q=p*21.8444667+n*pulse*me*smoothstep(0.,.3,e)*.09; q.x*=side;
  P=cam(q-vec3(0.,0.,eye.z)); N=cam(vec3(n.x*side,n.yz)); V=vec4(l,e,a); C=c*vec2(32.767,327.67);
  T=vec4(step(10.5,g),pick<-.5?1.:me,g<9.5?1.:0.,abs(g-7.)<.5?1.:0.);
  float w=1.-P.z/away; gl_Position=vec4(P.x*fit.x,P.y*fit.y,-P.z*.045*w,w);
}`;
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
  float e=V.y, ao=V.z, furrow=V.w, cloth=T.x, mus=T.z, hip=T.w, lit=mus*step(.001,V.x);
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
  vec3 lime=mix(vec3(.070,.185,.004),vec3(.300,.520,.008),V.x);
  lime*=mix(.62,1.,smoothstep(.0,.22,e))*(1.+slope*.6);
  lime=mix(lime,cold*.55+lime*vec3(.13,.17,.13),dim*(1.-T.y));
  vec3 c=mix(mix(skin,cold,mus),lime,lit); c=mix(c,mix(vec3(.008),vec3(.010,.024,.002),lit),deep*.92*mus);
  float stitch=cloth*(1.-smoothstep(.006,.006+max(.004,ep),abs(e-.072)))*smoothstep(-.2,.3,sin(fx*62.))*(1.-smoothstep(.010,.030,px));
  c=mix(c,vec3(.0105,.0110,.0125)*(1.+.8*knit+.6*row),cloth); c+=stitch*vec3(.030,.032,.036);
  // light
  vec3 dif=vec3(.13,.14,.155)*(.6+.4*n.y);
  float d1=dot(n,vec3(-.52,.60,.61)), d2=dot(n,vec3(.84,.16,.52)), d3=dot(n,vec3(.74,.30,-.60)), d4=dot(n,vec3(-.80,.22,-.56));
  dif+=vec3(1.62,1.59,1.52)*soft(d1,.45)+vec3(.34)*soft(d2,.5)+vec3(.95,.98,1.03)*soft(d3,.1)+vec3(.8,.83,.87)*soft(d4,.1);
  vec3 eyeTo=vec3(0.,0.,1.), r=reflect(-eyeTo,n); float f=pow(1.-max(n.z,0.),5.), open=ao*(1.-deep*.85);
  vec3 sharp=room(r,mix(.34,.12,max(cloth,1.-mus))), wide=room(r,.55);
  float s1=mix(.026+.42*f,.010+.14*f,cloth), s2=mix(.018+.18*f,.022+.26*f,cloth); s1*=mix(.75,1.,lit);
  vec3 o=c*dif*mix(ao*ao,ao,.35)+(sharp*s1+wide*s2)*open;
  o+=lime*lit*(1.-deep)*.05*T.y;
  o*=1.05; float m=max(o.r,max(o.g,o.b)); if(m>.62) o=mix(o*((.62+.38*(1.-exp(-(m-.62)/.38)))/m),vec3(.62+.38*(1.-exp(-(m-.62)/.38))),smoothstep(1.1,3.2,m)*.6);
  gl_FragColor=vec4(pow(o,vec3(.4545)),1.);
}`;

interface Mesh { v: WebGLBuffer; f: WebGLBuffer; n: number }
export interface Body {
  canvas: HTMLCanvasElement;
  /** Turns, goes close or back, in `ms`; `look` is told of every picture drawn. */
  go(to: Partial<Eye>, ms: number, spin?: number): void;
  /** Turns by so many degrees, with a finger or on from it. */
  turn(by: number, ms?: number): void;
  /** How brightly each muscle shines, 0 to 1, and which one is looked at (-1 for none). */
  light(levels: number[], ms: number): void;
  choose(i: number): void;
  eye(): Eye;
  /** Where a point of the body stands on the canvas, in its own px. */
  spot(p: readonly [number, number, number]): { x: number; y: number };
  /** Which muscle is under a finger: its number, or -1. */
  at(x: number, y: number): number;
  size(): void;
  end(): void;
}

const mod = (d: number) => ((d % 360) + 540) % 360 - 180; // prettier-ignore
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (2 - 2 * t) ** 3 / 2);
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
function read(...names: string[]) {
  const urls = names.map((n) => new URL(FILES[`./objects/${n}.bin`], location.href).href);
  return away(urls).catch(() => readFiles(urls));
}
/** The body that can move (src/moves/man.ts). */
export const readMan = () => read('body-light', 'man-bones') as Promise<Skin>;

/** Null when this phone cannot draw it: the names and numbers stand there anyway. */
export async function makeBody(look: (e: Eye) => void, lost: () => void): Promise<Body | null> {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'low-power' });
  if (!gl || !gl.getExtension('OES_element_index_uint') || !gl.getExtension('OES_standard_derivatives')) return null;
  const pr = gl.createProgram()!;
  for (const [t, s] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const h = gl.createShader(t)!;
    gl.shaderSource(h, s);
    gl.compileShader(h);
    if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) { if (import.meta.env.DEV) console.error(gl.getShaderInfoLog(h)); return null; }
    gl.attachShader(pr, h);
  } // prettier-ignore
  ['p', 'n', 'k', 'a', 'c'].forEach((a, i) => gl.bindAttribLocation(pr, i, a));
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
  gl.useProgram(pr);
  const at = (u: string) => gl.getUniformLocation(pr, u);
  const U = { side: at('side'), away: at('away'), pulse: at('pulse'), L: at('L'), turn: at('turn'), eye: at('eye'), fit: at('fit'), pick: at('pick'), dim: at('dim') };
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);
  gl.clearColor(0, 0, 0, 0);

  let light: Mesh | null = null,
    mesh: Mesh | null = null,
    half: BodyHalf | null = null,
    fine: BodyHalf | null = null,
    over = false,
    held = 0,
    rest = 0,
    slow = 0,
    before = 0,
    count = 0,
    spent = 0,
    chain = false,
    raf = 0,
    e: Eye = { ...WHOLE },
    lit = new Array<number>(12).fill(0),
    pick = -1,
    dim = 0,
    pulse = 0;
  const moves = new Map<string, (now: number) => boolean>();
  const take = (b: BodyHalf): Mesh => {
    const v = gl.createBuffer()!, f = gl.createBuffer()!; // prettier-ignore
    gl.bindBuffer(gl.ARRAY_BUFFER, v);
    gl.bufferData(gl.ARRAY_BUFFER, b.points, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, f);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, b.faces, gl.STATIC_DRAW);
    return { v, f, n: b.faces.byteLength / 4 };
  }; // prettier-ignore
  let on: Mesh | null = null;
  const use = (m: Mesh) => {
    if (on === m) return;
    on = m;
    gl.bindBuffer(gl.ARRAY_BUFFER, m.v);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.f);
    for (const [i, n, t, o] of [[0, 3, gl.SHORT, 0], [1, 3, gl.SHORT, 8], [3, 2, gl.UNSIGNED_BYTE, 14], [4, 2, gl.SHORT, 16]] as const) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, t, true, SIZE, o); }
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.UNSIGNED_BYTE, false, SIZE, 6);
  }; // prettier-ignore
  const drop = (m: Mesh) => { gl.deleteBuffer(m.v); gl.deleteBuffer(m.f); }; // prettier-ignore
  const far = () => e.span * 6;
  const fit = () => {
    const s = 2 / e.span;
    return [(s * canvas.height) / canvas.width, s];
  };
  const angles = () => [Math.sin(-e.yaw * Math.PI / 180), Math.cos(-e.yaw * Math.PI / 180), Math.sin(e.pitch * Math.PI / 180), Math.cos(e.pitch * Math.PI / 180)]; // prettier-ignore
  function draw(moving = false) {
    const m = moving && slow ? light : (mesh ?? light);
    if (!m || !canvas.width || over) return;
    use(m);
    gl!.viewport(0, 0, canvas.width, canvas.height);
    gl!.clear(gl!.COLOR_BUFFER_BIT | gl!.DEPTH_BUFFER_BIT);
    gl!.uniform1f(U.away, far());
    gl!.uniform1f(U.pulse, pulse);
    gl!.uniform1f(U.pick, pick);
    gl!.uniform1f(U.dim, dim);
    gl!.uniform1fv(U.L, lit);
    gl!.uniform4fv(U.turn, angles());
    gl!.uniform3f(U.eye, 0, 0, e.z);
    gl!.uniform2fv(U.fit, fit());
    for (const s of [1, -1]) {
      gl!.uniform1f(U.side, s);
      gl!.frontFace(s > 0 ? gl!.CCW : gl!.CW);
      gl!.drawElements(gl!.TRIANGLES, m.n, gl!.UNSIGNED_INT, 0);
    }
  }
  const step = (now: number) => {
    raf = 0;
    if (over) return;
    for (const [k, f] of [...moves]) if (!f(now)) moves.delete(k);
    const moving = moves.size > 0 || now < held;
    // Twelve pictures that took too long: from then on this phone turns the light body and shows the fine one standing still, then in fewer pixels too.
    if (chain) {
      spent += Math.min(now - before, 200);
      if (++count === 12) {
        if (spent > 12 * 26 && slow < 2 && ++slow === 2) body.size();
        count = spent = 0;
      }
    }
    before = now;
    chain = moves.size > 0;
    draw(moving);
    look(e);
    if (moves.size) ask();
    else if (moving) {
      clearTimeout(rest);
      rest = window.setTimeout(ask, 160);
    } else if (fine) {
      mesh = take(fine);
      on = null;
      fine = null;
      ask();
    }
  };
  const ask = () => void (raf ||= requestAnimationFrame(step));
  /** Runs `set` from 0 to 1 in `ms`. The same `key` begun again takes the place of the one before. */
  const run = (key: string, ms: number, set: (t: number) => void) => {
    let from = 0;
    if (reduced() || ms <= 0) {
      moves.delete(key);
      set(1);
    } else moves.set(key, (now) => (set(Math.min(1, (now - (from ||= now)) / ms)), now - from < ms));
    ask();
  };
  const cam = (p: readonly [number, number, number]) => {
    const [s, c, ps, pc] = angles(),
      z = p[2] - e.z,
      x = p[0] * c + p[1] * s,
      d = p[0] * s - p[1] * c;
    return { x, y: z * pc - d * ps, d: z * ps + d * pc };
  };
  const spot = (p: readonly [number, number, number]) => {
    const q = cam(p), w = 1 - q.d / far(), [fx, fy] = fit(); // prettier-ignore
    return { x: ((q.x * fx) / w / 2 + 0.5) * canvas.clientWidth, y: (0.5 - (q.y * fy) / w / 2) * canvas.clientHeight };
  };

  half = await read('body-light');
  light = take(half);
  const body: Body = {
    canvas,
    go(to, ms, spin = 0) {
      const a = { ...e },
        b = { ...e, ...to };
      b.yaw = a.yaw + mod(b.yaw - a.yaw) + spin;
      run('eye', ms, (t) => {
        const k = ease(t);
        e = { yaw: a.yaw + (b.yaw - a.yaw) * k, pitch: a.pitch + (b.pitch - a.pitch) * k, z: a.z + (b.z - a.z) * k, span: a.span * (b.span / a.span) ** k };
      });
    },
    turn(by, ms = 0) {
      const a = e.yaw;
      if (!ms) held = performance.now() + 140;
      run('eye', ms, (t) => (e = { ...e, yaw: a + by * (1 - (1 - t) ** 3) }));
    },
    light(levels, ms) {
      const a = [...lit];
      run('light', ms, (t) => (lit = a.map((x, i) => x + ((levels[i] ?? 0) - x) * t)));
    },
    choose(i) {
      const a = dim;
      pick = i;
      run('dim', 260, (t) => (dim = a + ((i < 0 ? 0 : 1) - a) * t));
      if (i >= 0 && !reduced()) run('pulse', 1100, (t) => (pulse = Math.sin(Math.PI * Math.min(1, t * 1.02)) ** 2));
    },
    eye: () => e,
    spot,
    at(x, y) {
      if (!half) return -1;
      const v = new Int16Array(half.points), u = new Uint8Array(half.points), q = [0, 0, 0] as [number, number, number]; // prettier-ignore
      let best = -1e9,
        hit = -1;
      // The nearest point to the eye within a finger's width of the touch.
      for (let i = 0; i < v.length; i += SIZE / 2)
        for (const s of [1, -1]) {
          q[0] = (s * v[i]) / 1500;
          q[1] = v[i + 1] / 1500;
          q[2] = v[i + 2] / 1500;
          const p = spot(q),
            r = Math.hypot(p.x - x, p.y - y);
          if (r > 9) continue;
          const near = cam(q).d - r * 0.06;
          if (near > best) [best, hit] = [near, u[i * 2 + 6] & 15];
        }
      return hit < 10 ? hit : -1;
    },
    size() {
      const k = Math.min(slow > 1 ? 2 : 3, window.devicePixelRatio || 1),
        w = Math.round(canvas.clientWidth * k),
        h = Math.round(canvas.clientHeight * k);
      if (!w || !h) return;
      if (w !== canvas.width || h !== canvas.height) [canvas.width, canvas.height] = [w, h];
      draw();
      look(e);
    },
    end() {
      over = true;
      cancelAnimationFrame(raf);
      clearTimeout(rest);
      for (const m of [light, mesh]) if (m) drop(m);
      light = mesh = half = fine = null;
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      canvas.remove();
    },
  };
  canvas.addEventListener('webglcontextlost', () => {
    if (over) return;
    body.end();
    lost();
  });
  // The fine one takes its place as soon as nothing moves, so that no turn stops for it.
  if (!small()) read('body-fine').then((b) => { if (over) return; fine = b; ask(); }, () => {}); // prettier-ignore
  return body;
}
