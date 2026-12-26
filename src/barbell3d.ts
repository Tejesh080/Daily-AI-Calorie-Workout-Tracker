// The loaded barbell, in three dimensions: the plates of a lift on a real bar, to look at from any side. Drawn with
// WebGL by hand, without a library. Everything on it is turned on a lathe, so each part is only its outline
// (how far along the bar, how far from its middle). Loaded with import() when a screen first shows one.

/** Radius and thickness of a gym's plates, in cm. */
const SIZE: Record<string, [r: number, w: number]> = {
  25: [22.5, 5.2], 20: [22.5, 4.4], 15: [20, 4], 10: [16.5, 3.4], 5: [12.5, 2.9], 2.5: [10, 2.4], 1.25: [8.2, 2],
}; // prettier-ignore
const SLEEVE = 47, // where the sleeve begins: the bar between the hands is drawn shorter than it is, or it is all bar
  SLOT = SLEEVE + 3.2, // the first plate stands against the collar
  END = SLEEVE + 41;
const RUBBER = 0, STEEL = 1, FACE = 2; // prettier-ignore
/** How long a plate takes to slide on, and how long after the one before it. */
const SLIDE_MS = 420, NEXT_MS = 80; // prettier-ignore

type Pt = [x: number, r: number, mat: number];
interface Part { n: number; at: number }
interface Plate { kg: number; x: number; from: number; t0: number; off?: boolean }

const VS = `attribute vec3 p;attribute vec3 n;attribute vec3 m;uniform mat4 vp;uniform mat3 rot;uniform vec3 at;uniform float flip;varying vec3 vn;varying vec3 vw;varying vec3 vm;
void main(){vec3 q=vec3((p.x+at.x)*flip,p.y,p.z);vec3 w=rot*q;vw=w;vn=rot*vec3(n.x*flip,n.y,n.z);vm=vec3(m.x*sign(n.x*flip),m.yz);gl_Position=vp*vec4(w,1.);}`;
// A photographer's table: a wide lamp overhead, a tall one at the side, and the colour of the card coming back from below.
const FS = `precision highp float;varying vec3 vn;varying vec3 vw;varying vec3 vm;uniform vec3 eye;uniform vec3 floorc;uniform sampler2D tex;uniform float has;
float box(vec2 q,vec2 h,float s){vec2 d=smoothstep(h+s,h-s,abs(q));return d.x*d.y;}
vec3 room(vec3 r,float s){vec3 c=mix(floorc*.55,vec3(.16,.16,.17),smoothstep(-.35,.25+s*.4,r.y));
 if(r.y>.02)c+=vec3(1.9,1.86,1.8)*box(r.xz/r.y-vec2(-.25,.35),vec2(1.25,.55),.06+s*1.5);
 float z=max(-r.x,.02);c+=vec3(.75,.8,.9)*box(vec2(r.z,r.y)/z-vec2(.25,.35),vec2(.22,.9),.05+s)*step(.02,-r.x);return c;}
vec3 chrome(vec3 r){float u=r.y;vec3 c=mix(floorc*.75,vec3(.13,.13,.14),smoothstep(-.42,-.02,u));c+=vec3(1.5,1.48,1.44)*smoothstep(.1,.42,u)*(1.-.72*smoothstep(.62,.9,u));return c+vec3(.5,.52,.56)*smoothstep(.55,.8,-r.x)*smoothstep(-.3,.1,u);}
void main(){vec3 N=normalize(vn),V=normalize(eye-vw);if(dot(N,V)<0.)N=-N;vec3 R=reflect(-V,N);float f=pow(1.-max(dot(N,V),0.),5.);
 vec3 L=normalize(vec3(-.35,.85,.45));float d=max(dot(N,L),0.);float up=N.y*.5+.5;vec3 c;
 if(vm.z>.5&&vm.z<1.5){c=chrome(R)*mix(vec3(.86,.85,.83),vec3(1.),f)+.03+.12*d;}
 else{vec3 a=vec3(.0125,.0125,.014);if(vm.z>1.5&&has>.5){vec4 t=texture2D(tex,vm.xy*.5+.5);a=mix(a,t.rgb,t.a);}
  c=a*(.55+1.5*d+.5*up)+floorc*a*(1.-up)*1.2+room(R,.3)*(.02+.34*f);}
 c=c/(1.+c*.22);gl_FragColor=vec4(pow(c,vec3(1./2.2)),1.);}`;
const SVS = `attribute vec2 p;uniform mat4 vp;uniform mat3 rot;uniform vec4 box;uniform float y;varying vec2 q;void main(){q=p;vec3 w=rot*vec3(box.x+p.x*box.z,0.,box.y+p.y*box.w);w.y=y;gl_Position=vp*vec4(w,1.);}`;
const SFS = `precision mediump float;varying vec2 q;uniform float a;void main(){float d=clamp(1.-dot(q,q),0.,1.);gl_FragColor=vec4(vec3(0.),a*d*d);}`;

/** The outline of a plate: a raised rim, a dished face with the number on it, and a steel hub. */
function plateOutline(R: number, w: number): Pt[] {
  const b = Math.min(0.7, w * 0.22), rim = R * 0.86, dish = w * 0.16, hub = Math.min(5.6, R * 0.42); // prettier-ignore
  const half: Pt[] = [
    [w, 2.6, STEEL], [w, hub - 0.4, STEEL], [w - 0.3, hub, STEEL], [w - dish, hub, RUBBER],
    [w - dish, hub + 0.4, FACE], [w - dish, rim - 0.6, FACE], [w - dish * 0.4, rim, RUBBER], [w, rim + 0.5, RUBBER], [w, R - b, RUBBER],
    [w - b * 0.3, R - b * 0.3, RUBBER], [w - b, R, RUBBER],
  ]; // prettier-ignore
  return [...half, ...half.map(([x, r, m]): Pt => [w - x, r, m]).reverse()];
}
const BAR: Pt[] = [
  [-SLEEVE, 1.55, STEEL], [SLEEVE, 1.55, STEEL], [SLEEVE, 3.9, STEEL], [SLEEVE + 0.4, 4.3, STEEL], [SLEEVE + 2.6, 4.3, STEEL], [SLEEVE + 3, 3.9, STEEL],
  [SLEEVE + 3, 2.55, STEEL], [END - 0.5, 2.55, STEEL], [END, 2.1, STEEL], [END, 0, STEEL],
]; // prettier-ignore

/** Turns an outline round the bar: triangles with their own normals, so an edge stays an edge. */
function lathe(o: Pt[], R: number, seg = 72): number[] {
  const out: number[] = [];
  for (let i = 0; i < o.length - 1; i++) {
    const [x0, r0, m0] = o[i], [x1, r1, m1] = o[i + 1]; // prettier-ignore
    let nx = r0 - r1, nr = x1 - x0; // prettier-ignore
    const l = Math.hypot(nx, nr);
    if (!l) continue;
    // The outline runs inwards out on one face and back on the other: a normal always points away from the solid.
    nx /= l;
    nr /= l;
    const m = m0 === m1 ? m0 : Math.min(m0, m1) === STEEL ? STEEL : RUBBER;
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * 2 * Math.PI, b = ((k + 1) / seg) * 2 * Math.PI; // prettier-ignore
      const v = (x: number, r: number, t: number) => out.push(x, r * Math.cos(t), r * Math.sin(t), nx, nr * Math.cos(t), nr * Math.sin(t), (r * Math.sin(t)) / R, (r * Math.cos(t)) / R, m);
      v(x0, r0, a); v(x1, r1, a); v(x1, r1, b); v(x0, r0, a); v(x1, r1, b); v(x0, r0, b); // prettier-ignore
    }
  }
  return out;
}

/** The number on a plate, as it is cast in one: twice, once the right way up on either side of the hub. */
function face(kg: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  g.translate(256, 256);
  g.fillStyle = '#EDEAE2';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '600 104px Figures, Text, sans-serif';
  for (const turn of [0, Math.PI]) {
    g.save();
    g.rotate(turn);
    g.fillText(String(kg), 0, -146);
    g.restore();
  }
  g.strokeStyle = '#EDEAE2';
  g.lineWidth = 5;
  for (const a of [0, Math.PI]) {
    g.beginPath();
    g.arc(0, 0, 146, a - 0.62, a + 0.62);
    g.stroke();
  }
  return c;
}

type M = number[];
const mul = (a: M, b: M): M => Array.from({ length: 16 }, (_, i) => [0, 1, 2, 3].reduce((s, k) => s + a[k * 4 + (i % 4)] * b[(i >> 2) * 4 + k], 0));
const rad = (d: number) => (d * Math.PI) / 180;
const ease = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 4);

export interface Barbell {
  el: HTMLCanvasElement;
  /** The plates of one side, biggest first; the other side is the same. `play`: they slide on one after another. */
  load(side: number[], play: boolean): void;
  /** Put into the page again, or the page changed its size or colours. */
  redraw(): void;
}

/** One canvas for the whole app: it moves to wherever a barbell is shown. Null where the browser cannot draw it. */
export function makeBarbell(still: () => boolean, tint: () => [number, number, number]): Barbell | null {
  const el = document.createElement('canvas');
  const gl = el.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'low-power' });
  if (!gl) return null;
  const prog = (v: string, f: string) => {
    const p = gl.createProgram()!;
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]] as [number, string][]) {
      const sh = gl.createShader(t)!;
      gl.shaderSource(sh, s);
      gl.compileShader(sh);
      gl.attachShader(p, sh);
    } // prettier-ignore
    gl.linkProgram(p);
    return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null;
  };
  const P = prog(VS, FS), Q = prog(SVS, SFS); // prettier-ignore
  if (!P || !Q) return null;
  const parts: Record<string, Part> = {}, data: number[] = []; // prettier-ignore
  const add = (k: string, o: Pt[], R: number, seg?: number) => {
    parts[k] = { at: data.length / 9, n: 0 };
    for (const x of lathe(o, R, seg)) data.push(x);
    parts[k].n = data.length / 9 - parts[k].at;
  };
  add('bar', BAR, 5, 40);
  for (const [k, [R, w]] of Object.entries(SIZE)) add(k, plateOutline(R, w), R);
  const buf = gl.createBuffer(), quad = gl.createBuffer(); // prettier-ignore
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);
  const texes = new Map<number, WebGLTexture>();
  const texOf = (kg: number) => {
    let t = texes.get(kg);
    if (t) return t;
    t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, face(kg));
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    texes.set(kg, t);
    return t;
  };

  const YAW = 56, PITCH = 13; // prettier-ignore
  let plates: Plate[] = [],
    yaw = YAW,
    pitch = PITCH,
    speed = 0,
    held = false,
    asked = 0,
    last = 0;

  function draw(now: number) {
    const w = el.clientWidth, h = el.clientHeight; // prettier-ignore
    if (!w || !h) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = Math.round(w * dpr), H = Math.round(h * dpr); // prettier-ignore
    if (el.width !== W || el.height !== H) {
      el.width = W;
      el.height = H;
    }
    gl!.viewport(0, 0, W, H);
    gl!.clearColor(0, 0, 0, 0);
    gl!.clear(gl!.COLOR_BUFFER_BIT | gl!.DEPTH_BUFFER_BIT);
    const cy = Math.cos(rad(yaw)), sy = Math.sin(rad(yaw)), cp = Math.cos(rad(pitch)), sp = Math.sin(rad(pitch)); // prettier-ignore
    const rot = [cy, 0, sy, 0, 1, 0, -sy, 0, cy];
    // The camera stands a little above the bar and looks at the plates that are nearer.
    const D = 215, eye = [0, D * sp, D * cp], f = 1 / Math.tan(rad(Math.min(32, 21.5 * Math.max(1, 1.9 / (w / h)))) / 2), n = 40, r = 600; // prettier-ignore
    const proj = [f / (W / H), 0, 0, 0, 0, f, 0, 0, 0, 0, (r + n) / (n - r), -1, 0, 0, (2 * r * n) / (n - r), 0];
    const shift = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0.02, 0.09, 0, 1];
    const view = [1, 0, 0, 0, 0, cp, sp, 0, 0, -sp, cp, 0, 0, 0, -D, 1];
    const vp = mul(shift, mul(proj, view));
    const bright = tint();
    // Shadows on the table, softest first.
    gl!.useProgram(Q);
    gl!.enable(gl!.BLEND);
    gl!.blendFunc(gl!.ONE, gl!.ONE_MINUS_SRC_ALPHA);
    gl!.disable(gl!.DEPTH_TEST);
    gl!.bindBuffer(gl!.ARRAY_BUFFER, quad);
    const qp = gl!.getAttribLocation(Q!, 'p');
    gl!.enableVertexAttribArray(qp);
    gl!.vertexAttribPointer(qp, 2, gl!.FLOAT, false, 0, 0);
    const U = (p: WebGLProgram, k: string) => gl!.getUniformLocation(p, k);
    gl!.uniformMatrix4fv(U(Q!, 'vp'), false, vp);
    gl!.uniformMatrix3fv(U(Q!, 'rot'), false, rot);
    const at = (p: Plate) => {
      const t = still() ? 1 : ease((now - p.t0) / SLIDE_MS);
      return p.off ? p.x + (END + 14 - p.x) * t : p.from + (p.x - p.from) * t;
    };
    const big = plates.length ? Math.max(...plates.map((p) => SIZE[p.kg][0])) : 4;
    gl!.uniform1f(U(Q!, 'y'), -big);
    const shade = (x: number, len: number, wide: number, a: number) => {
      for (const s of [1, -1]) {
        gl!.uniform4f(U(Q!, 'box'), x * s, 0, len, wide);
        gl!.uniform1f(U(Q!, 'a'), a);
        gl!.drawArrays(gl!.TRIANGLES, 0, 6);
      }
    };
    if (plates.length) {
      const on = plates.filter((p) => !p.off), x0 = SLOT, x1 = on.reduce((m, p) => Math.max(m, p.x + SIZE[p.kg][1]), SLOT); // prettier-ignore
      shade((x0 + x1) / 2, (x1 - x0) / 2 + 13, big * 1.15, 0.2);
      shade((x0 + x1) / 2, (x1 - x0) / 2 + 3.5, big * 0.5, 0.42);
    }
    gl!.disable(gl!.BLEND);
    gl!.enable(gl!.DEPTH_TEST);
    gl!.useProgram(P);
    gl!.bindBuffer(gl!.ARRAY_BUFFER, buf);
    [['p', 0], ['n', 12], ['m', 24]].forEach(([k, o]) => {
      const a = gl!.getAttribLocation(P!, k as string);
      gl!.enableVertexAttribArray(a);
      gl!.vertexAttribPointer(a, 3, gl!.FLOAT, false, 36, o as number);
    }); // prettier-ignore
    gl!.uniformMatrix4fv(U(P!, 'vp'), false, vp);
    gl!.uniformMatrix3fv(U(P!, 'rot'), false, rot);
    gl!.uniform3fv(U(P!, 'eye'), eye);
    gl!.uniform3fv(U(P!, 'floorc'), bright);
    const put = (k: string, x: number, s: number) => {
      gl!.uniform3f(U(P!, 'at'), x, 0, 0);
      gl!.uniform1f(U(P!, 'flip'), s);
      gl!.drawArrays(gl!.TRIANGLES, parts[k].at, parts[k].n);
    };
    gl!.uniform1f(U(P!, 'has'), 0);
    put('bar', 0, 1);
    put('bar', 0, -1);
    gl!.uniform1f(U(P!, 'has'), 1);
    for (const p of plates) {
      gl!.bindTexture(gl!.TEXTURE_2D, texOf(p.kg));
      put(String(p.kg), at(p), 1);
      put(String(p.kg), at(p), -1);
    }
  }

  /** Draws while something moves, and then stops: a barbell that stands still costs nothing. */
  function frame(now: number) {
    asked = 0;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    let more = plates.some((p) => now - p.t0 < SLIDE_MS);
    if (!held && (Math.abs(yaw - YAW) > 0.05 || Math.abs(speed) > 0.5)) {
      // Let go, it swings on and comes back to where it stood, the shortest way.
      const to = YAW + 360 * Math.round((yaw + speed * 0.18 - YAW) / 360);
      speed += ((to - yaw) * 46 - speed * 9.5) * dt;
      yaw += speed * dt;
      pitch += (PITCH - pitch) * Math.min(1, dt * 8);
      more = true;
    } else if (!held) {
      yaw = YAW;
      pitch = PITCH;
      speed = 0;
    }
    plates = plates.filter((p) => !p.off || now - p.t0 < SLIDE_MS);
    draw(now);
    if (more) ask();
  }
  const ask = () => {
    if (!asked && el.isConnected) asked = requestAnimationFrame(frame);
  };

  el.addEventListener('pointerdown', (e) => {
    held = true;
    speed = 0;
    el.setPointerCapture?.(e.pointerId);
    let px = e.clientX, py = e.clientY, pt = e.timeStamp; // prettier-ignore
    const move = (m: PointerEvent) => {
      const dx = (m.clientX - px) * 0.55;
      speed = still() ? 0 : dx / Math.max(0.008, (m.timeStamp - pt) / 1000);
      yaw += dx;
      pitch = Math.max(-4, Math.min(42, pitch + (m.clientY - py) * 0.25));
      [px, py, pt] = [m.clientX, m.clientY, m.timeStamp];
      ask();
    };
    const up = () => {
      held = false;
      if (still()) [yaw, pitch] = [YAW, PITCH];
      el.removeEventListener('pointermove', move);
      ask();
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up, { once: true });
    el.addEventListener('pointercancel', up, { once: true });
  });
  // The phone took the picture's memory for something else: what is on screen goes, the words beside it stay.
  el.addEventListener('webglcontextlost', () => el.remove());

  return {
    el,
    load(side, play) {
      const now = performance.now();
      const was = plates.filter((p) => !p.off), next: Plate[] = []; // prettier-ignore
      let x = SLOT, late = 0; // prettier-ignore
      side.filter((kg) => SIZE[kg]).forEach((kg, i) => {
        const same = was[i]?.kg === kg && next.length === i ? was[i] : null;
        if (same && same.x === x) next.push(same);
        else next.push({ kg, x, from: END + 14, t0: play && !still() ? now + late++ * NEXT_MS : -1e9 });
        x += SIZE[kg][1] + 0.12;
      });
      const gone = was.filter((p) => !next.includes(p)).map((p) => ({ ...p, off: true, t0: now }));
      plates = play && !still() ? [...next, ...gone] : next;
      ask();
    },
    redraw: ask,
  };
}
