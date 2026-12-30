'use strict';
/* global GL, lerp */
/* eslint-disable @typescript-eslint/no-unused-vars -- plain scripts on one page: the next one uses these names */
// A small house for the graphics chip: solid shapes, one sun with real shadows, a soft light from the open sky.

/* ---------- places and turns ---------- */
const M4 = {
  id: () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
  mul(a, b) {
    const o = new Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  },
  move: (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1],
  size: (x, y = x, z = x) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1],
  turnX: (a) => ((c, s) => [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1])(Math.cos(a), Math.sin(a)),
  turnY: (a) => ((c, s) => [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1])(Math.cos(a), Math.sin(a)),
  turnZ: (a) => ((c, s) => [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])(Math.cos(a), Math.sin(a)),
  look(eye, at, up = [0, 1, 0]) {
    const z = V.unit(V.sub(eye, at)),
      x = V.unit(V.cross(up, z)),
      y = V.cross(z, x);
    return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V.dot(x, eye), -V.dot(y, eye), -V.dot(z, eye), 1];
  },
  lens: (tx, ty, n, f, sx = 0, sy = 0) => [1 / tx, 0, 0, 0, 0, 1 / ty, 0, 0, sx, sy, -(f + n) / (f - n), -1, 0, 0, (-2 * f * n) / (f - n), 0],
  flat: (w, h, n, f) => [1 / w, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1],
  at: (m, p) => [0, 1, 2, 3].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]),
};
const V = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  unit: (a) => ((l) => a.map((v) => v / l))(Math.hypot(...a) || 1),
};

/* ---------- shapes ---------- */
class Shape {
  constructor() {
    this.d = [];
  }
  tri(a, b, c, col, na, nb = na, nc = na) {
    const n = na || V.unit(V.cross(V.sub(b, a), V.sub(c, a)));
    this.d.push(...a, ...n, ...col, ...b, ...(nb || n), ...col, ...c, ...(nc || n), ...col);
    return this;
  }
  quad(a, b, c, d, col) {
    return this.tri(a, b, c, col).tri(a, c, d, col);
  }
  box([x, y, z], [X, Y, Z], col, skip = '') {
    const s = (k) => !skip.includes(k);
    if (s('f')) this.quad([x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z], col);
    if (s('b')) this.quad([X, y, z], [x, y, z], [x, Y, z], [X, Y, z], col);
    if (s('l')) this.quad([x, y, z], [x, y, Z], [x, Y, Z], [x, Y, z], col);
    if (s('r')) this.quad([X, y, Z], [X, y, z], [X, Y, z], [X, Y, Z], col);
    if (s('t')) this.quad([x, Y, Z], [X, Y, Z], [X, Y, z], [x, Y, z], col);
    if (s('u')) this.quad([x, y, z], [X, y, z], [X, y, Z], [x, y, Z], col);
    return this;
  }
  /** Turns an outline [radius, height] around its middle. Corners sharper than `crease` stay sharp. */
  turn(line, col, n = 40, crease = 0.8) {
    const nrm = [];
    for (let i = 0; i < line.length - 1; i++) {
      const dx = line[i + 1][0] - line[i][0],
        dy = line[i + 1][1] - line[i][1],
        l = Math.hypot(dx, dy) || 1;
      nrm.push([dy / l, -dx / l]);
    }
    const soft = (i, j) => {
      const a = nrm[i],
        b = nrm[j];
      if (!b || a[0] * b[0] + a[1] * b[1] < crease) return a;
      const l = Math.hypot(a[0] + b[0], a[1] + b[1]);
      return [(a[0] + b[0]) / l, (a[1] + b[1]) / l];
    };
    const at = ([r, y], c, s) => [r * c, y, r * s];
    for (let k = 0; k < n; k++) {
      const a0 = (k / n) * Math.PI * 2,
        a1 = ((k + 1) / n) * Math.PI * 2,
        [c0, s0, c1, s1] = [Math.cos(a0), Math.sin(a0), Math.cos(a1), Math.sin(a1)];
      for (let i = 0; i < line.length - 1; i++) {
        const [p, q] = [line[i], line[i + 1]],
          np = soft(i, i - 1),
          nq = soft(i, i + 1),
          k3 = col.length === 3 && !Array.isArray(col[0]) ? col : col[i];
        if (q[0] > 1e-4) this.tri(at(p, c0, s0), at(q, c0, s0), at(q, c1, s1), k3, at(np, c0, s0), at(nq, c0, s0), at(nq, c1, s1));
        if (p[0] > 1e-4) this.tri(at(p, c0, s0), at(q, c1, s1), at(p, c1, s1), k3, at(np, c0, s0), at(nq, c1, s1), at(np, c1, s1));
      }
    }
    return this;
  }
  ball(r, col, n = 24) {
    const line = [];
    for (let i = 0; i <= n; i++) line.push([Math.sin((i / n) * Math.PI) * r, -Math.cos((i / n) * Math.PI) * r]);
    return this.turn(line, col, n * 2);
  }
  /** A bent tube through points, with its own thickness at each of them. */
  tube(points, thick, col, n = 14) {
    const ring = points.map((p, i) => {
      const a = points[Math.max(0, i - 1)],
        b = points[Math.min(points.length - 1, i + 1)],
        t = V.unit(V.sub(b, a)),
        u = V.unit(V.cross(t, Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])),
        w = V.cross(t, u);
      return Array.from({ length: n + 1 }, (_, k) => {
        const an = (k / n) * Math.PI * 2,
          d = [0, 1, 2].map((j) => u[j] * Math.cos(an) + w[j] * Math.sin(an));
        return [d.map((v, j) => p[j] + v * thick[i]), d];
      });
    });
    for (let i = 0; i < ring.length - 1; i++)
      for (let k = 0; k < n; k++) {
        const [a, na] = ring[i][k],
          [b, nb] = ring[i][k + 1],
          [c, nc] = ring[i + 1][k + 1],
          [d, nd] = ring[i + 1][k],
          at = (j) => (Array.isArray(col[0]) ? col[Math.min(col.length - 1, j)] : col);
        this.tri(a, b, c, at(i), na, nb, nc).tri(a, c, d, at(i), na, nc, nd);
      }
    return this;
  }
  /** Takes in another shape, moved and turned. */
  with(shape, m = M4.id(), col) {
    const d = shape.d;
    for (let i = 0; i < d.length; i += 9) {
      const p = M4.at(m, [d[i], d[i + 1], d[i + 2]]),
        n = V.unit([0, 1, 2].map((r) => m[r] * d[i + 3] + m[4 + r] * d[i + 4] + m[8 + r] * d[i + 5]));
      this.d.push(p[0], p[1], p[2], ...n, ...(col || [d[i + 6], d[i + 7], d[i + 8]]));
    }
    return this;
  }
  /** What one sees inside an arched opening of the width w: its floor, sides, arch and back. */
  niche(w, h, deep, inner, back) {
    const s = new Shape().wall(0, w, 0, h + w / 2, [[0, 0, w, h]], deep, inner, inner, back),
      keep = [];
    for (let i = 0; i < s.d.length; i += 27) if (s.d[i + 2] || s.d[i + 11] || s.d[i + 20]) keep.push(...s.d.slice(i, i + 27));
    this.d.push(...keep);
    return this;
  }
  /** An arched board standing on y = 0, from x = 0 to w. */
  board(w, h, thick, col) {
    const N = 20,
      r = w / 2,
      arc = (u) => h + Math.sqrt(Math.max(0, r * r - (u - r) ** 2)),
      at = (k) => (w * (1 - Math.cos((k / N) * Math.PI))) / 2;
    for (let k = 0; k < N; k++) {
      const [a, b] = [at(k), at(k + 1)],
        [c, d] = [arc(a), arc(b)];
      this.quad([a, 0, thick], [b, 0, thick], [b, d, thick], [a, c, thick], col);
      this.quad([b, 0, 0], [a, 0, 0], [a, c, 0], [b, d, 0], col);
      this.quad([a, c, thick], [b, d, thick], [b, d, 0], [a, c, 0], col);
    }
    return this.quad([0, 0, 0], [0, 0, thick], [0, h, thick], [0, h, 0], col).quad([w, 0, thick], [w, 0, 0], [w, h, 0], [w, h, thick], col);
  }
  /** A sign that lies on a ball of the size 1, seen from the front between these places. */
  onBall(x0, x1, y0, y1, col, n = 10, r = 1.015) {
    const at = (i, j) => {
      const x = lerp(x0, x1, i / n),
        y = lerp(y0, y1, j / n),
        p = [x, y, Math.sqrt(Math.max(0, 1 - x * x - y * y))];
      return [p.map((v) => v * r), p];
    };
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const [a, b, c, d] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
        this.tri(a[0], b[0], c[0], col, a[1], b[1], c[1]).tri(a[0], c[0], d[0], col, a[1], c[1], d[1]);
      }
    return this;
  }
  /** A palm leaf in the plane z = 0, from the origin to the right, `long` units. */
  palm(long, col) {
    const mid = (t) => [long * t, -0.42 * long * t * t],
      n = 19;
    for (let i = 0; i < n; i++) {
      const [a, b] = [mid(i / n), mid((i + 1) / n)];
      this.quad([a[0], a[1] - 0.02, 0], [b[0], b[1] - 0.02, 0], [b[0], b[1] + 0.02, 0], [a[0], a[1] + 0.02, 0], col);
      const t = (i + 1.5) / (n + 2),
        l = long * 0.42 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.62)), 0.7) + 0.05,
        [x, y] = mid(t),
        lean = Math.atan2(-0.84 * t, 1);
      for (const side of [1, -1]) {
        const d = lean + side * lerp(1.15, 0.35, t),
          [c, s] = [Math.cos(d), Math.sin(d)],
          w = 0.052 * long * (1 - 0.35 * t);
        this.tri([x - s * w * 0.5, y + c * w * 0.5, 0], [x + s * w * 0.5, y - c * w * 0.5, 0], [x + c * l, y + s * l - 0.12 * l, 0], col);
      }
    }
    return this;
  }
  /** A wall in the plane z = 0 with arched openings [x, y, width, height of the straight part], each `deep` units deep. */
  wall(x0, x1, y0, y1, holes, deep, col, inner, back) {
    const cuts = [...new Set([x0, x1, ...holes.flatMap(([x, , w]) => [x, x + w])])].sort((a, b) => a - b),
      N = 20;
    for (let i = 0; i < cuts.length - 1; i++) {
      const [a, b] = [cuts[i], cuts[i + 1]],
        inside = holes.filter(([x, , w]) => a >= x - 1e-6 && b <= x + w + 1e-6).sort((p, q) => p[1] - q[1]);
      let y = y0;
      for (const [x, hy, w, h, flat] of inside) {
        if (hy > y) this.quad([a, y, 0], [b, y, 0], [b, hy, 0], [a, hy, 0], col);
        const r = w / 2,
          top = hy + h + (flat ? 0 : r),
          arc = (u) => (flat ? hy + h : hy + h + Math.sqrt(Math.max(0, r * r - (u - x - r) ** 2)));
        for (let k = 0; k < N; k++) {
          const u0 = lerp(x, x + w, (1 - Math.cos((k / N) * Math.PI)) / 2),
            u1 = lerp(x, x + w, (1 - Math.cos(((k + 1) / N) * Math.PI)) / 2),
            [v0, v1] = [arc(u0), arc(u1)],
            n = (u) => (flat ? [0, -1, 0] : V.unit([-(u - x - r), -(arc(u) - hy - h) - 1e-4, 0]));
          if (!flat) this.quad([u0, v0, 0], [u1, v1, 0], [u1, top, 0], [u0, top, 0], col);
          if (!inner) continue;
          this.tri([u0, v0, 0], [u0, v0, -deep], [u1, v1, -deep], inner, n(u0), n(u0), n(u1)).tri([u0, v0, 0], [u1, v1, -deep], [u1, v1, 0], inner, n(u0), n(u1), n(u1));
          if (back) this.quad([u0, hy, -deep], [u1, hy, -deep], [u1, v1, -deep], [u0, v0, -deep], back);
        }
        y = top;
        if (!inner) continue;
        this.quad([x, hy, 0], [x + w, hy, 0], [x + w, hy, -deep], [x, hy, -deep], inner);
        this.quad([x, hy, 0], [x, hy, -deep], [x, hy + h, -deep], [x, hy + h, 0], inner);
        this.quad([x + w, hy, -deep], [x + w, hy, 0], [x + w, hy + h, 0], [x + w, hy + h, -deep], inner);
      }
      if (y < y1) this.quad([a, y, 0], [b, y, 0], [b, y1, 0], [a, y1, 0], col);
    }
    return this;
  }
}

/* ---------- the picture ----------
 * `kind` says what something is made of: 0 plaster, 1 painted on a wall, 2 glazed, 3 brass, 5 floor tiles,
 * 6 baked (dark spots), 7 grains. */
const HOUSE_VERT = `
layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec3 aC;
uniform mat4 uVP,uM;out vec3 vW,vN,vC,vL;
void main(){vec4 w=uM*vec4(aP,1.);vW=w.xyz;vL=aP;vN=mat3(uM)*aN;vC=aC;gl_Position=uVP*w;}`;
const HOUSE_FRAG = `precision highp sampler2DShadow;
in vec3 vW,vN,vC,vL;out vec4 o;
uniform mat4 uSun,uSky,uLeafVP,uM;uniform highp sampler2DShadow uSunMap,uSkyMap,uLeafMap;uniform sampler2D uText,uWas;
uniform vec3 uToSun,uSunCol,uSkyCol,uSkyLow,uSkyHigh,uEye,uTint,uWall[4],uFloor;uniform float uKind,uAlpha,uSoft,uWipe,uLeaf,uGlow;
float hash(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float spin(){return fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832;}
float inSun(vec3 w,vec3 n){vec3 s=(uSun*vec4(w+n*.022,1.)).xyz*.5+.5;float r=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)r+=texture(uSunMap,vec3(s.xy+vec2(x,y)*uSoft,s.z-.0007));return r/9.;}
float leaves(vec3 w){if(uLeaf<.01)return 1.;vec3 s=(uLeafVP*vec4(w,1.)).xyz*.5+.5;if(s.x<0.||s.y<0.||s.x>1.||s.y>1.)return 1.;
  float r=0.;for(int i=0;i<4;i++){float a=float(i)*1.5708+.6;r+=texture(uLeafMap,vec3(s.xy+vec2(cos(a),sin(a))*.0021,s.z));}
  return mix(1.,r*.25,uLeaf);}
float open(vec3 w,vec3 n){vec3 s=(uSky*vec4(w+n*.09,1.)).xyz*.5+.5;float r=0.,q=spin();
  for(int i=0;i<16;i++){float a=float(i)*2.39996+q,d=sqrt((float(i)+.5)/16.);r+=texture(uSkyMap,vec3(s.xy+vec2(cos(a),sin(a))*d*.085,s.z-.003*(1.+d*5.)));}
  return r/16.;}
vec3 from(vec3 w,vec3 n){vec3 b=vec3(0); // light that comes back from the four walls and the floor
  vec3 to[4]=vec3[4](vec3(0,0,-1),vec3(1,0,0),vec3(0,0,1),vec3(-1,0,0));
  for(int i=0;i<4;i++){float d=max(0.,2.-dot(w,to[i]));b+=uWall[i]*max(0.,.5+.5*dot(n,to[i])-.02)/(1.+d*d*1.3);}
  return b+uFloor*(.5-.5*n.y)*1.1/(1.+max(w.y,0.)*max(w.y,0.)*.35);}
float tile(vec2 p){vec2 f=abs(fract(p)-.5),w=fwidth(p);float e=max(f.x,f.y);return smoothstep(.5-.012-max(w.x,w.y),.5-.004,e);}
void main(){
  vec3 n=normalize(vN),v=normalize(uEye-vW);if(dot(n,v)<0.)n=-n;
  vec3 c=vC*uTint;float al=uAlpha;
  if(uKind>.5&&uKind<1.5){float edge=uWipe*1.5-(vC.x+.16*noise(vec3(vC.y*9.,vC.x*2.,1.))+.05*noise(vec3(vC.y*70.,3.,1.)));
    float t=mix(texture(uWas,vC.xy).r,texture(uText,vC.xy).r,smoothstep(0.,.05,edge));al*=t;c=uTint;if(al<.004)discard;
    al*=.93+.09*noise(vec3(vC.xy*vec2(30.,240.),2.));al=min(al,1.);}
  float big=noise(vW*1.6)*.6+noise(vW*4.7)*.4,fine=noise(vW*58.);
  if(uKind<1.5)c*=.94+.10*big+.035*fine;
  if(uKind>4.5&&uKind<5.5){vec2 p=vW.xz*1.25+.5;vec2 id=floor(p);c*=.95+.09*hash(vec3(id,3.))+.04*fine;c*=1.-.30*tile(p);}
  if(uKind>5.5&&uKind<6.5){float b=noise(vL*vec3(19.,5.,19.))*.6+noise(vL*vec3(43.,9.,43.))*.4;c=mix(c,vec3(.23,.085,.025),smoothstep(.60,.80,b)*.75);c*=.93+.12*noise(vL*9.);}
  if(uKind>6.5&&uKind<7.5){vec3 q=vL*44.;c*=.72+.42*noise(q)+.10*noise(q*2.3);n=normalize(n+.55*(vec3(noise(q+3.),noise(q+7.),noise(q+13.))-.5));}
  float d=max(dot(n,uToSun),0.),sh=d>0.?inSun(vW,n)*mix(1.,leaves(vW),smoothstep(.1,1.4,vW.y)):0.,op=open(vW,n),up=.5+.5*n.y;
  vec3 sky=uSkyCol*mix(.30,1.,op)*(.5+.5*up),light=uSunCol*d*sh+sky+from(vW,n)*(.35+.65*op);
  vec3 col=c*light;
  if(uKind>1.5&&uKind<2.5){ // glazed: the sky and the sun lie on it
    vec3 r=reflect(-v,n);float f=.045+.955*pow(1.-max(dot(n,v),0.),5.);
    vec3 env=mix(uFloor*1.3,mix(uSkyLow,uSkyHigh,.5)*1.15,smoothstep(-.12,.55,r.y));
    col=mix(col,env,clamp(f,0.,1.)*(.35+.65*op))+uSunCol*(pow(max(dot(r,uToSun),0.),340.)*2.2+pow(max(dot(r,uToSun),0.),24.)*.05)*max(sh,.12);
  }
  if(uKind>2.5&&uKind<3.5){ // spun brass: the light lies on it in two wedges, and rings are cut into it
    vec3 r=reflect(-v,n),h=normalize(v+uToSun),tg=normalize(mat3(uM)*vec3(-vL.z,0.,vL.x)+1e-5);float R=length(vL.xz);
    float cut=smoothstep(.012,.0,abs(R-.98))+smoothstep(.009,.0,abs(R-.93))+smoothstep(.009,.0,abs(R-.42))*.8,ring=.5+.5*sin(R*260.+noise(vec3(R*40.,1.,1.))*6.);
    float a=atan(vL.z,vL.x),leaf=smoothstep(.02,.0,abs(abs(fract(a*24./6.2832)-.5)-.5*sqrt(max(0.,1.-pow(abs(R-.70)/.17,2.)))*.86))*step(abs(R-.70),.17);
    float t1=dot(tg,h),wedge=pow(sqrt(max(0.,1.-t1*t1)),90.)*pow(max(dot(n,h),0.),3.);
    vec3 env=mix(vec3(.62,.40,.24),vec3(1.25,1.12,.92),smoothstep(-.2,.9,r.y+.15*sin(r.x*3.+r.z*2.)));
    col=c*(env*(.30+.50*op)*(.92+.10*ring)+uSunCol*sh*(.30*d+.85*wedge*(.8+.3*ring)));
    col*=1.-.45*clamp(cut+leaf*.75,0.,1.);}
  col+=c*uGlow;
  col=1.-exp(-1.18*col);
  o=vec4(pow(max(col,0.),vec3(1./2.2)),1.)*al;
}`;

/** Words painted on a wall. They are drawn as large as the box they get: the letters stretch to fill it. */
const WIDTHS = [['ultra-condensed', 50], ['extra-condensed', 62.5], ['condensed', 75], ['semi-condensed', 87.5], ['normal', 100], ['semi-expanded', 112.5], ['expanded', 125], ['extra-expanded', 150]];
class Paint {
  constructor(house, w, h, px = 256) {
    Object.assign(this, { house, w, h, key: null, wipe: 1 });
    if (!house.ok) return;
    const cv = (this.cv = document.createElement('canvas'));
    cv.width = Math.min(1536, Math.round(w * px));
    cv.height = Math.round((cv.width * h) / w);
    this.pen = cv.getContext('2d', { willReadFrequently: false });
    const g = house.gl.g;
    this.tex = [0, 1].map(() => {
      const t = house.gl.texture(g.LINEAR_MIPMAP_LINEAR);
      g.texImage2D(g.TEXTURE_2D, 0, g.R8, 1, 1, 0, g.RED, g.UNSIGNED_BYTE, new Uint8Array(1));
      g.generateMipmap(g.TEXTURE_2D);
      return t;
    });
  }
  /** Every line: { t, x, y, w, h, fit: 0 stretch, or 'left' to keep its shape }, in the units of the wall, y from the foot. */
  set(list, { quick } = {}) {
    const key = JSON.stringify(list);
    if (key === this.key) return false;
    this.key = key;
    if (!this.house.ok) return true;
    const { pen, cv } = this,
      k = cv.width / this.w;
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.fillStyle = '#000';
    pen.fillRect(0, 0, cv.width, cv.height);
    pen.fillStyle = '#fff';
    pen.textBaseline = 'alphabetic';
    for (const { t, x, y, w, h, side, tri, calm } of list) {
      if (tri) {
        // a mark that says which way something can be pulled
        const turn = { r: 0, d: 1, l: 2, u: 3 }[tri] * (Math.PI / 2);
        pen.setTransform(k, 0, 0, k, (x + w / 2) * k, cv.height - (y + h / 2) * k);
        pen.rotate(turn);
        pen.beginPath();
        pen.moveTo(h / 2, 0);
        pen.lineTo(-h / 3, h / 2);
        pen.lineTo(-h / 3, -h / 2);
        pen.fill();
      }
      if (!t) continue;
      pen.setTransform(1, 0, 0, 1, 0, 0);
      const size = 300;
      let best = null;
      for (const [name, wide] of WIDTHS) {
        pen.font = `900 ${size}px Anybody`;
        pen.fontStretch = name;
        const m = pen.measureText(t),
          cap = pen.measureText('H').actualBoundingBoxAscent,
          long = m.actualBoundingBoxRight + m.actualBoundingBoxLeft,
          off = calm ? Math.abs(wide - calm) + (long / cap > (w / h) * 1.02 ? 200 + wide : 0) : Math.abs(Math.log(long / cap / (w / h)));
        if (!best || off < best.off) best = { off, name, m, cap, long, wide };
      }
      pen.fontStretch = best.name;
      const ky = (h * k) / best.cap;
      let kx = (w * k) / best.long;
      // a short word is not pulled wider than its widest letters
      kx = Math.min(kx, ky * (side || calm ? 1 : 1.3));
      const free = w * k - best.long * kx,
        left = side === 'left' ? 0 : side === 'right' ? free : free / 2;
      pen.setTransform(kx, 0, 0, ky, x * k + left + best.m.actualBoundingBoxLeft * kx, cv.height - y * k);
      pen.fillText(t, 0, 0);
    }
    const g = this.house.gl.g;
    if (!quick) this.tex.reverse();
    g.bindTexture(g.TEXTURE_2D, this.tex[1]);
    g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, true);
    g.texImage2D(g.TEXTURE_2D, 0, g.R8, g.RED, g.UNSIGNED_BYTE, cv);
    g.generateMipmap(g.TEXTURE_2D);
    g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false);
    if (!quick) this.wipe = 0;
    return true;
  }
}

const PLAIN = { tint: [1, 1, 1], alpha: 1, kind: 0, sun: true, sky: true, seen: true, on: true, glow: 0 };
class House {
  constructor(canvas) {
    this.gl = new GL(canvas, { antialias: true, depth: true });
    const g = this.gl.g;
    this.ok = !!g;
    this.things = [];
    if (!g) return;
    this.main = this.gl.program(HOUSE_FRAG, HOUSE_VERT);
    this.deep = this.gl.program('void main(){}', 'layout(location=0) in vec3 aP;uniform mat4 uVP,uM;void main(){gl_Position=uVP*uM*vec4(aP,1.);}');
    this.sunMap = this.map(1536);
    this.skyMap = this.map(512);
    this.leafMap = this.map(512);
    this.leaves = [];
    this.blank = this.gl.texture();
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4));
    this.behind = this.gl.program('uniform vec3 uLow,uHigh;in vec2 vUv;out vec4 o;void main(){o=vec4(pow(mix(uLow,uHigh,smoothstep(.55,1.,vUv.y)),vec3(1./2.2)),1.);}');
    this.none = g.createVertexArray();
  }
  map(n) {
    const g = this.gl.g,
      tex = g.createTexture(),
      fb = g.createFramebuffer();
    g.bindTexture(g.TEXTURE_2D, tex);
    g.texStorage2D(g.TEXTURE_2D, 1, g.DEPTH_COMPONENT24, n, n);
    for (const [k, v] of [
      [g.TEXTURE_MIN_FILTER, g.LINEAR],
      [g.TEXTURE_MAG_FILTER, g.LINEAR],
      [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE],
      [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE],
      [g.TEXTURE_COMPARE_MODE, g.COMPARE_REF_TO_TEXTURE],
      [g.TEXTURE_COMPARE_FUNC, g.LEQUAL],
    ])
      g.texParameteri(g.TEXTURE_2D, k, v);
    g.bindFramebuffer(g.FRAMEBUFFER, fb);
    g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, tex, 0);
    g.drawBuffers([g.NONE]);
    return { tex, fb, n };
  }
  /** Puts a shape on the graphics chip and in the house. `sun` and `sky`: does it keep light from others; `seen`: is it drawn. */
  add(shape, opt = {}) {
    if (!this.ok) return { ...PLAIN, m: M4.id(), ...opt };
    const g = this.gl.g,
      vao = g.createVertexArray(),
      buf = g.createBuffer();
    g.bindVertexArray(vao);
    g.bindBuffer(g.ARRAY_BUFFER, buf);
    g.bufferData(g.ARRAY_BUFFER, new Float32Array(shape.d), g.STATIC_DRAW);
    for (let i = 0; i < 3; i++) {
      g.enableVertexAttribArray(i);
      g.vertexAttribPointer(i, 3, g.FLOAT, false, 36, i * 12);
    }
    g.bindVertexArray(null);
    const t = { vao, n: shape.d.length / 9, ...PLAIN, m: M4.id(), ...opt };
    this.things.push(t);
    return t;
  }
  /** The same shape once more, somewhere else. */
  again(t, opt = {}) {
    const c = { ...t, m: M4.id(), on: true, ...opt };
    this.things.push(c);
    return c;
  }
  take(t) {
    const i = this.things.indexOf(t);
    if (i >= 0) this.things.splice(i, 1);
  }
  draw({ vp, eye, toSun, sunCol, skyCol, skyLow, skyHigh, walls, floor, leaf = 0, soft = 1.5, mid = [0, 3.5, 0] }) {
    const g = this.gl.g,
      box = 5.4,
      up = Math.abs(toSun[1]) > 0.98 ? [0, 0, 1] : [0, 1, 0],
      sunVP = M4.mul(M4.flat(box, box, 0.1, 30), M4.look(mid.map((v, i) => v + toSun[i] * 14), mid, up)),
      above = V.unit([0.02, 1, 0.03]),
      skyVP = M4.mul(M4.flat(3.6, 3.6, 0.1, 16), M4.look(above.map((v) => v * 12), [0, 0, 0], [0, 0, 1])),
      here = this.things.filter((x) => x.on),
      shown = here.filter((x) => x.seen && x.alpha > 0.003),
      solid = { m: null };
    g.enable(g.DEPTH_TEST);
    g.depthMask(true);
    g.disable(g.BLEND);
    g.disable(g.CULL_FACE);
    const vpAt = (this.vpAt ??= g.getUniformLocation(this.deep.p, 'uVP')),
      mAt = (this.mAt ??= g.getUniformLocation(this.deep.p, 'uM'));
    for (const [map, m, list] of [
      [this.sunMap, sunVP, here.filter((x) => x.sun && x.alpha > 0.5)],
      [this.skyMap, skyVP, here.filter((x) => x.sky && x.alpha > 0.5)],
      ...(leaf > 0.01 ? [[this.leafMap, sunVP, this.leaves]] : []),
    ]) {
      g.bindFramebuffer(g.FRAMEBUFFER, map.fb);
      g.viewport(0, 0, map.n, map.n);
      g.clear(g.DEPTH_BUFFER_BIT);
      this.deep.use({});
      g.uniformMatrix4fv(vpAt, false, m);
      for (const x of list) {
        g.uniformMatrix4fv(mAt, false, x.m);
        g.bindVertexArray(x.vao);
        g.drawArrays(g.TRIANGLES, 0, x.n);
      }
    }
    this.gl.into(null);
    g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    // the sky far behind
    g.disable(g.DEPTH_TEST);
    g.bindVertexArray(this.none);
    this.behind.use({ uLow: skyLow, uHigh: skyHigh });
    this.gl.quad();
    g.enable(g.DEPTH_TEST);
    const p = this.main.p,
      loc = (this.locs ??= {}),
      L = (n) => (n in loc ? loc[n] : (loc[n] = g.getUniformLocation(p, n)));
    this.main.use({ uToSun: toSun, uSunCol: sunCol, uSkyCol: skyCol, uSkyLow: skyLow, uSkyHigh: skyHigh, uFloor: floor, uEye: eye, uSoft: soft / this.sunMap.n, uLeaf: leaf, uWall: { list: '3', data: new Float32Array(walls.flat()) } });
    g.uniformMatrix4fv(L('uVP'), false, vp);
    g.uniformMatrix4fv(L('uSun'), false, sunVP);
    g.uniformMatrix4fv(L('uLeafVP'), false, sunVP);
    g.uniformMatrix4fv(L('uSky'), false, skyVP);
    [
      [this.sunMap, 'uSunMap'],
      [this.skyMap, 'uSkyMap'],
      [this.leafMap, 'uLeafMap'],
    ].forEach(([m, name], i) => {
      g.activeTexture(g.TEXTURE0 + i);
      g.bindTexture(g.TEXTURE_2D, m.tex);
      g.uniform1i(L(name), i);
    });
    g.uniform1i(L('uText'), 3);
    g.uniform1i(L('uWas'), 4);
    const put = (x) => {
      g.uniformMatrix4fv(L('uM'), false, x.m);
      g.uniform3fv(L('uTint'), x.tint);
      g.uniform1f(L('uKind'), x.kind);
      g.uniform1f(L('uAlpha'), x.alpha);
      g.uniform1f(L('uGlow'), x.glow);
      if (x.paint) {
        g.activeTexture(g.TEXTURE4);
        g.bindTexture(g.TEXTURE_2D, x.paint.tex[0]);
        g.activeTexture(g.TEXTURE3);
        g.bindTexture(g.TEXTURE_2D, x.paint.tex[1]);
        g.uniform1f(L('uWipe'), x.paint.wipe);
      }
      if (!!x.inside !== solid.m) {
        solid.m = !!x.inside;
        if (x.inside) g.enable(g.CULL_FACE);
        else g.disable(g.CULL_FACE);
      }
      g.bindVertexArray(x.vao);
      g.drawArrays(g.TRIANGLES, 0, x.n);
    };
    // solid things, then what is painted on them or see-through
    for (const x of shown) if (x.kind !== 1 && x.alpha >= 1) put(x);
    g.enable(g.BLEND);
    g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    g.depthMask(false);
    for (const x of shown) if (x.kind === 1 || x.alpha < 1) put(x);
    g.depthMask(true);
    g.bindVertexArray(null);
  }
}
