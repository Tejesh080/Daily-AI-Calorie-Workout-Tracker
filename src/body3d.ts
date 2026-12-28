// The body of "Muscles this week" on Train, in real 3D (owner, 28 December 2026: "it doesn't have any 3d motion or anything it feels useless and
// also they are hard to identify the body parts"). The model is the owner's own, from Tripo; scripts/muscles_3d cuts it into its muscles.
// Drawn by a few lines of WebGL and no library. Loaded with import() once the card is near, drawn only while something moves, and let go
// when Train is left, so that the rest of the app does not notice it.
import { reduced } from './motion';
import { readBody, type BodyHalf } from './body.worker';

const FILES: Record<string, string> = import.meta.glob('./objects/body-*.bin', { eager: true, query: '?url', import: 'default' });
/** Where the camera stands: the turn (0 is the front, in degrees), from above, the height it looks at and how much it sees, in decimetres. */
export interface Eye { yaw: number; pitch: number; z: number; span: number }
export const WHOLE: Eye = { yaw: 0, pitch: 3, z: 8.72, span: 18.6 };
/** In the order of GROUPS (src/muscles.ts). */
export const CLOSE: Eye[] = [
  [14, 4, 13, 6.6], [180, 4, 12.7, 8], [28, 8, 13.4, 7], [12, 4, 12, 7.6], [164, 4, 12.2, 7.6],
  [12, 3, 6.9, 7], [172, 3, 6.6, 7], [158, 5, 8.5, 6], [168, 3, 3.6, 6.6], [12, 4, 11, 6.4],
].map(([yaw, pitch, z, span]) => ({ yaw, pitch, z, span })); // prettier-ignore

const VERT = `
attribute vec3 p; attribute vec3 n; attribute vec2 k; attribute vec2 a;
uniform float side, away, pulse, L[12], pick; uniform vec4 turn; uniform vec3 eye; uniform vec2 fit;
varying vec3 N; varying vec4 V, T;
vec3 cam(vec3 v){ vec3 q=vec3(v.x*turn.y+v.y*turn.x, v.z, v.x*turn.x-v.y*turn.y); return vec3(q.x, q.y*turn.w-q.z*turn.z, q.y*turn.z+q.z*turn.w); }
void main(){
  float end=step(15.5,k.x), g=k.x-16.*end, skin=step(9.5,g), l=0.; for(int i=0;i<10;i++) if(abs(float(i)-g)<.5) l=L[i];
  float me=abs(g-pick)<.5?1.:0., e=k.y/254.;
  vec3 q=p*21.8444667+n*pulse*me*e*e*.10; q.x*=side;
  vec3 c=cam(q-vec3(0.,0.,eye.z)); N=cam(vec3(n.x*side,n.yz)); V=vec4(l,e*(1.-skin),a); T=vec4(e*skin,pick<-.5?1.:me,l>0.?1.:0.,l>0.?1.-end:0.);
  float w=1.-c.z/away; gl_Position=vec4(c.x*fit.x,c.y*fit.y,-c.z*.045*w,w);
}`;
// The light of a dark studio, fixed to the camera: a soft key from above on the left, a little from the front, two strong ones from behind.
const FRAG = `
precision highp float; varying vec3 N; varying vec4 V, T; uniform float dim;
float ggx(float nh,float r){ float a=r*r*r*r, d=nh*nh*(a-1.)+1.; return a/(3.1416*d*d); }
void main(){
  vec3 n=normalize(N); float e=V.y, ao=V.z, cloth=smoothstep(.35,.75,T.x), h=mix(V.w,.72,cloth);
  float crease=1.-smoothstep(.12,.42,h), lit=smoothstep(.20,.46,e)*T.z;
  vec3 base=mix(vec3(.062,.067,.077),vec3(.010,.011,.013),crease*.8); base=mix(base,vec3(.0075,.008,.0095),max(cloth,T.w*(1.-smoothstep(.25,.60,e))));
  vec3 lime=mix(vec3(.055,.150,.0),vec3(.265,.470,.008),smoothstep(.36,.95,h));
  lime=mix(vec3(.022,.066,.0),lime,smoothstep(.18,.80,e)); lime=mix(lime,vec3(.007,.022,.0),crease*.85);
  lime*=mix(.30,1.,V.x)*mix(dim,1.,T.y);
  vec3 c=mix(base,lime,lit), dif=vec3(0.), sp=vec3(0.); float r=mix(.42,.40,lit);
  for(int i=0;i<5;i++){
    vec3 l, t; float w;
    if(i==0){ l=vec3(-.52,.74,.43); t=vec3(3.3,3.22,3.10); w=.16; }
    else if(i==1){ l=vec3(.70,.10,.70); t=vec3(.40); w=.45; }
    else if(i==2){ l=vec3(.74,.40,-.54); t=vec3(4.3,4.5,4.7); w=.02; }
    else if(i==3){ l=vec3(-.80,.24,-.55); t=vec3(3.3,3.45,3.6); w=.02; }
    else { l=vec3(0.,.99,.12); t=vec3(.9); w=.10; }
    float d=dot(n,l), f; vec3 hv=normalize(l+vec3(0.,0.,1.)); float nh=max(dot(n,hv),0.); f=.04+.96*pow(1.-hv.z,5.);
    dif+=t*max((d+w)/(1.+w),0.); sp+=t*smoothstep(0.,.25,d)*max(d,0.)*(ggx(nh,r)*.8*f+ggx(nh,.24)*.18*f);
  }
  dif+=vec3(.20,.215,.24)*(.55+.45*n.y);
  vec3 o=c*dif*mix(ao*ao,1.,.12)+sp*mix(1.,.35,crease)*ao*.8+lime*lit*.07;
  o*=1.12; float m=max(o.r,max(o.g,o.b)); if(m>.70) o*=(.70+.30*(1.-exp(-(m-.70)/.30)))/m;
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
const small = () => {
  const n = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean; effectiveType?: string } };
  return (n.deviceMemory ?? 8) <= 3 || !!n.connection?.saveData || /2g|3g/.test(n.connection?.effectiveType ?? '');
};
const away = (url: string) =>
  new Promise<BodyHalf>((done, no) => {
    const w = new Worker(new URL('./body.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<BodyHalf | null>) => { w.terminate(); if (e.data) done(e.data); else no(new Error('body')); }; // prettier-ignore
    w.onerror = () => { w.terminate(); no(new Error('body')); }; // prettier-ignore
    w.postMessage(url);
  });
/** Read beside the page; where a worker cannot start, in it. */
function read(name: string) {
  const url = new URL(FILES[`./objects/body-${name}.bin`], location.href).href;
  return away(url).catch(async () => {
    const r = await fetch(url);
    if (!r.ok) throw new Error(String(r.status));
    return readBody(new Uint8Array(await r.arrayBuffer()));
  });
}

/** Null when this phone cannot draw it: the names and numbers stand there anyway. */
export async function makeBody(look: (e: Eye) => void, lost: () => void): Promise<Body | null> {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'low-power' });
  if (!gl || !gl.getExtension('OES_element_index_uint')) return null;
  const pr = gl.createProgram()!;
  for (const [t, s] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const h = gl.createShader(t)!;
    gl.shaderSource(h, s);
    gl.compileShader(h);
    if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) { if (import.meta.env.DEV) console.error(gl.getShaderInfoLog(h)); return null; }
    gl.attachShader(pr, h);
  } // prettier-ignore
  ['p', 'n', 'k', 'a'].forEach((a, i) => gl.bindAttribLocation(pr, i, a));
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
    dim = 1,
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
    for (const [i, n, t, o] of [[0, 3, gl.SHORT, 0], [1, 3, gl.SHORT, 8], [3, 2, gl.UNSIGNED_BYTE, 14]] as const) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, t, true, 16, o); }
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.UNSIGNED_BYTE, false, 16, 6);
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

  half = await read('light');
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
      run('dim', 260, (t) => (dim = a + ((i < 0 ? 1 : 0.32) - a) * t));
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
      for (let i = 0; i < v.length; i += 8)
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
  if (!small()) read('fine').then((b) => { if (over) return; fine = b; ask(); }, () => {}); // prettier-ignore
  return body;
}
