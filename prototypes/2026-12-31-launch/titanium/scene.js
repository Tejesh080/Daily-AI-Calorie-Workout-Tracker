'use strict';
/* global $, clamp, GL, lerp, onDraw, Sharpness, Spring, still */
/* eslint-disable @typescript-eslint/no-unused-vars, @typescript-eslint/no-unused-expressions -- plain scripts on one page: the next one uses these names */
// A plate of brushed titanium. Heat grows a skin of oxide on it, a few millionths of a centimetre thick, and
// how thick it is gives the colour: straw, bronze, violet, blue, gold, rose, green. Sizes are page pixels, y goes down.

/** The colour of titanium under an oxide skin of 0 to 255 nanometres, from how light behaves in a thin film. */
function oxide() {
  const metal = [[380, 2, 2.85], [450, 2.27, 3.04], [500, 2.4, 3.2], [550, 2.54, 3.43], [600, 2.67, 3.64], [650, 2.76, 3.84], [720, 2.9, 4]],
    film = [[380, 2.62], [420, 2.52], [480, 2.43], [550, 2.37], [650, 2.32], [720, 2.3]];
  const at = (T, x) => {
    const i = Math.max(1, T.findIndex((r) => x <= r[0])),
      a = T[i - 1],
      f = (x - a[0]) / (T[i][0] - a[0]);
    return a.slice(1).map((v, k) => v + (T[i][k + 1] - v) * f);
  };
  // complex numbers as pairs
  const mul = ([a, b], [c, d]) => [a * c - b * d, a * d + b * c],
    div = ([a, b], [c, d]) => [(a * c + b * d) / (c * c + d * d), (b * c - a * d) / (c * c + d * d)];
  const bell = (x, m, l, r) => Math.exp(-0.5 * ((x - m) / (x < m ? l : r)) ** 2);
  const eye = (l) => [
    1.056 * bell(l, 599.8, 37.9, 31) + 0.362 * bell(l, 442, 16, 26.7) - 0.065 * bell(l, 501.1, 20.4, 26.2),
    0.821 * bell(l, 568.8, 46.9, 40.5) + 0.286 * bell(l, 530.9, 16.3, 31.1),
    1.217 * bell(l, 437, 11.8, 36) + 0.681 * bell(l, 459, 26, 13.8),
  ];
  const out = new Float32Array(256 * 4);
  for (let d = 0; d < 256; d++) {
    const sum = [0, 0, 0],
      all = [0, 0, 0];
    for (let l = 385; l < 716; l += 10) {
      const [n, k] = at(metal, l),
        [m] = at(film, l),
        top = [(1 - m) / (1 + m), 0],
        turn = (4 * Math.PI * m * d) / l,
        back = mul(div([m - n, k], [m + n, -k]), [Math.cos(turn), -Math.sin(turn)]),
        low = mul(top, back),
        [a, b] = div([top[0] + back[0], back[1]], [1 + low[0], low[1]]);
      eye(l).forEach((c, i) => ((sum[i] += c * (a * a + b * b)), (all[i] += c)));
    }
    const [x, y, z] = sum.map((v, i) => (v / all[i]) * [0.9505, 1, 1.089][i]),
      c = [3.2406 * x - 1.5372 * y - 0.4986 * z, -0.9689 * x + 1.8758 * y + 0.0415 * z, 0.0557 * x - 0.204 * y + 1.057 * z],
      grey = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    c.forEach((v, i) => (out[d * 4 + i] = Math.max(0.004, grey + (v - grey) * 1.12)));
    out[d * 4 + 3] = 1;
  }
  return out;
}

/** Letters as distance to their edge: that is what lets them be cut, polished and melted into each other. */
class Letters {
  constructor(gl, font) {
    const g = gl.g;
    Object.assign(this, { gl, font, size: 112, pad: 26, x: 0, y: 0, W: 1536, H: 1032, cut: {}, wide: {} });
    this.tex = gl.texture();
    g.texStorage2D(g.TEXTURE_2D, 1, g.R16F, this.W, this.H);
    this.pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    this.pen.canvas.width = 240;
    this.high = this.pen.canvas.height = 172;
    this.base = 26 + 92;
  }
  set() {
    this.pen.font = this.font.replace('$', `${this.size}px`);
    this.pen.fillStyle = '#fff';
  }
  /** Squared distance to the nearest cell that is 0. */
  far(cell, w, h) {
    const n = Math.max(w, h),
      f = new Float64Array(n),
      v = new Uint16Array(n),
      z = new Float64Array(n + 1);
    const run = (at, step, len) => {
      v[0] = 0;
      z[0] = -1e20;
      z[1] = 1e20;
      f[0] = cell[at];
      for (let q = 1, k = 0, s; q < len; q++) {
        f[q] = cell[at + q * step];
        do {
          const r = v[k];
          s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2;
        } while (s <= z[k] && --k > -1);
        v[++k] = q;
        z[k] = s;
        z[k + 1] = 1e20;
      }
      for (let q = 0, k = 0; q < len; q++) {
        while (z[k + 1] < q) k++;
        cell[at + q * step] = f[v[k]] + (q - v[k]) ** 2;
      }
    };
    for (let x = 0; x < w; x++) run(x, w, h);
    for (let y = 0; y < h; y++) run(y * w, 1, w);
  }
  get(c) {
    if (this.cut[c]) return this.cut[c];
    this.set();
    const { pen, pad, high: h } = this,
      adv = pen.measureText(c).width,
      w = Math.ceil(adv + pad * 2);
    pen.clearRect(0, 0, 240, h);
    pen.fillText(c, pad, this.base);
    const a = pen.getImageData(0, 0, w, h).data,
      n = w * h,
      out = new Float64Array(n),
      inn = new Float64Array(n),
      dist = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const d = 0.5 - a[i * 4 + 3] / 255;
      out[i] = d === 0.5 ? 1e20 : Math.max(0, d) ** 2;
      inn[i] = d === -0.5 ? 1e20 : Math.max(0, -d) ** 2;
    }
    this.far(out, w, h);
    this.far(inn, w, h);
    for (let i = 0; i < n; i++) dist[i] = Math.sqrt(inn[i]) - Math.sqrt(out[i]);
    if (this.x + w > this.W) (this.x = 0), (this.y += h);
    const g = this.gl.g;
    g.bindTexture(g.TEXTURE_2D, this.tex);
    g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false);
    g.pixelStorei(g.UNPACK_ALIGNMENT, 4);
    g.texSubImage2D(g.TEXTURE_2D, 0, this.x, this.y, w, h, g.RED, g.FLOAT, dist);
    const box = [this.x, this.y, this.x + w, this.y + h];
    this.x += w;
    return (this.cut[c] = { box, at: [box[0] + pad + adv / 2, box[1] + this.base], w: adv });
  }
  /** Where the middle of each letter lies, from the left, for a size of 1. */
  row(text) {
    if (this.wide[text]) return this.wide[text];
    this.set();
    const to = (i) => this.pen.measureText(text.slice(0, i)).width / this.size,
      x = [...text].map((_, i) => (to(i) + to(i + 1)) / 2 - 0.012 * i);
    return (this.wide[text] = { x, w: to(text.length) - 0.012 * (text.length - 1) });
  }
}

const STAMP = `uniform vec4 uAt; uniform vec2 uRes; out vec2 vP;
void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);vP=mix(uAt.xy,uAt.zw,q);vec2 p=vP/uRes*2.-1.;gl_Position=vec4(p.x,-p.y,0,1);}`;
// red: distance to the edge of a letter. green: distance into a hollow. blue: 0 engraved, 1 cut right through. alpha: how thick the plate looks there
const SHAPE = `
in vec2 vP; out vec4 o; uniform sampler2D uTex; uniform vec2 uSize,uMid; uniform vec4 uA,uB,uAo,uBo,uHow,uBox; uniform vec3 uWarm;
float one(vec4 c,vec4 a){
  if(a.w<=0.)return -.17*uHow.w;
  vec2 q=a.xy+(vP-uMid)/a.w,k=clamp(q,c.xy+.5,c.zw-.5);
  float d=texture(uTex,k/uSize).r;
  if(uHow.x>0.){vec2 e=vec2(28.*uHow.x*(1.-uHow.x),0);d=d*.28+.18*(texture(uTex,(k+e)/uSize).r+texture(uTex,(k-e)/uSize).r+texture(uTex,(k+e.yx)/uSize).r+texture(uTex,(k-e.yx)/uSize).r);}
  return (d-length(q-k))*a.w;
}
void main(){
  float d;
  if(uBox.z>0.){vec2 q=abs(vP-uBox.xy)-uBox.zw+uHow.w;d=uHow.w-length(max(q,0.))-min(max(q.x,q.y),0.);d+=uHow.y;}
  else d=mix(one(uA,uAo),one(uB,uBo),uHow.x)+uHow.y;
  if(uWarm.y>0.){o=vec4(uWarm.x,0,0,uWarm.y*smoothstep(-2.5,2.5,d));return;}
  if(uHow.z<0.){o=vec4(-60.,d,0,0);return;}
  o=vec4(d,-60.,uHow.z*smoothstep(-15.,-8.,d),uWarm.z*smoothstep(-9.,-5.,d));
}`;
const SPREAD = `
in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uStep; uniform vec4 uGo;
void main(){
  vec4 c=texture(uTex,vUv);float t=c.r*.3125+(texture(uTex,vUv+uStep*1.35).r+texture(uTex,vUv-uStep*1.35).r)*.3125+(texture(uTex,vUv+uStep*3.2).r+texture(uTex,vUv-uStep*3.2).r)*.03125;
  t*=uGo.x; // it cools
  float k=c.g;if(uGo.y>0.)k+=(t-k)*(t>k?uGo.y:uGo.z);
  o=vec4(t,k,0,1);
}`;
const POINT = `in vec2 vP; out vec4 o; uniform vec4 uSpot; uniform vec3 uWarm;
void main(){float d=length(vP-uSpot.xy)/uSpot.z;o=vec4(uWarm.x,0,0,uWarm.y*exp(-d*d));}`;
const PLATE = `
out vec4 o; uniform sampler2D uType,uHeat,uFilm,uGrain; uniform vec2 uRes,uC,uGrid,uTilt,uBands; uniform float uPx,uTurn,uLit,uT,uGrowth,uPulse; uniform vec4 uFront,uWeld,uArc; uniform vec3 uBase,uFire;
float rnd(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec4 ty(vec2 p){return texture(uType,vec2(p.x/uRes.x,1.-p.y/uRes.y));}
vec3 film(float nm){return texture(uFilm,vec2((clamp(nm,0.,255.)+.5)/256.,.5)).rgb;}
vec2 warm(vec2 p){ // smooth between the cells
  vec2 q=vec2(p.x/uRes.x,1.-p.y/uRes.y)*uGrid-.5,i=floor(q),f=q-i;
  vec2 w0=(1.-f)*(1.-f)*(1.-f)/6.,w1=(4.-6.*f*f+3.*f*f*f)/6.,w3=f*f*f/6.,w2=1.-w0-w1-w3,g0=w0+w1,g1=w2+w3;
  vec2 a=(i+.5+w1/g0-1.)/uGrid,b=(i+.5+w3/g1+1.)/uGrid;
  return (texture(uHeat,a).rg*g0.x+texture(uHeat,vec2(b.x,a.y)).rg*g1.x)*g0.y+(texture(uHeat,vec2(a.x,b.y)).rg*g0.x+texture(uHeat,b).rg*g1.x)*g1.y;
}
float beam(float a,float phi,float w){float s=cos(a-phi);return exp(-s*s/(w*w));}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(rnd(i),rnd(i+vec2(1,0)),f.x),mix(rnd(i+vec2(0,1)),rnd(i+vec2(1,1)),f.x),f.y);}
// the light of hot metal: dull red, orange, pale yellow
vec3 ember(float x){x=max(x,0.);return vec3(1.25,.0,.0)*smoothstep(0.,.5,x)+vec3(.45,.50,.035)*smoothstep(.14,.85,x)+vec3(.2,.42,.42)*smoothstep(.55,1.25,x);}
void main(){
  vec2 p=vec2(gl_FragCoord.x,uRes.y*uPx-gl_FragCoord.y)/uPx,v=p-uC;
  float r=length(v)+1e-3,a=atan(v.y,v.x);
  // the brush went from the middle outwards, in hair-fine grooves, each a little off true
  float fine=2048./(6.2832*r*uPx),u=a/6.2832;vec2 q1=vec2(u,r/1500.),q2=vec2(u*2.+.37,r/900.);
  float l1=max(0.,log2(fine)),l2=max(0.,log2(fine*2.));
  float g1=textureLod(uGrain,q1,l1).r,g2=textureLod(uGrain,q2,l2).r,broad=textureLod(uGrain,q1,l1+3.).r;
  float g=((g1-broad)*.9+(g2-textureLod(uGrain,q2,l2+3.).r)*.9+(broad-.5)*.55)*smoothstep(3.,70.,r);
  vec2 h=warm(p);vec4 k=ty(p);float d=k.r;
  vec4 kx=ty(p+vec2(1,0)),ky=ty(p+vec2(0,1)),mx=ty(p-vec2(1,0)),my=ty(p-vec2(0,1));
  vec2 gr=vec2(kx.r-mx.r,ky.r-my.r)*.5,cr=vec2(kx.g-mx.g,ky.g-my.g)*.5;
  vec2 l=normalize(vec2(-.52+.3*sin(uTurn),-.85));

  // the light: one broad window and a narrow one
  float b=beam(a+g*.26,uTurn,.60)+.42*beam(a+g*.40,uTurn+1.12,.22);
  b=mix(.60,b,smoothstep(8.,190.,r));
  float far=r/uRes.y,pool=mix(.86,1.,exp(-far*far*4.2));
  // a new colour spreads from where the plate was touched, with the heat running ahead of it
  float n1=vn(p/70.),n2=vn(p/210.+vec2(uT*.055,-uT*.04)),off=length(p-uFront.xy)-uFront.z+g*34.+(n1-.5)*34.;
  float base=mix(uBase.x,uBase.y,smoothstep(uFront.w,-uFront.w,off));
  // on silver the skin grows where it is hot, on blue it thins: both go through violet and bronze, never through yellow and green
  float way=1.-1.72*smoothstep(28.,56.,base);
  base+=way*uPulse*exp(-pow(off/(off>0.?44.:190.),2.));
  float x=length(v/uFire.xy)*(1.+(n1-.5)*.10+(n2-.5)*.14);
  float skinThick=base+uFire.z*exp(-pow(x,1.7))+way*uGrowth*(1.-exp(-1.3*h.g))+(n2-.5)*uBase.z;
  vec3 skin=film(skinThick+g*5.);
  float light=(.66+.72*b)*pool*uLit;
  vec3 c=skin*light*(1.+g*.55)+vec3(.045)*b*b*pool*uLit;
  // the flame lights the grooves around it, in a bow along the circle it stands on
  if(uArc.w>0.){
    vec2 vl=uArc.xy-uC;float rl=length(vl)+1e-3,dr=r-rl,dt=r*acos(clamp(dot(v,vl)/(r*rl),-1.,1.)),ad=length(p-uArc.xy);
    float glint=1./(1.+dr*dr/900.+dt*dt/14000.),close=1./(1.+ad*ad/5200.);
    c+=uArc.w*(skin*vec3(1.,.80,.55)*(glint*.55+close*.28)*(1.+g*1.5)+vec3(1.,.72,.38)*.55*exp(-ad*ad/(uArc.z*uArc.z*5.)));
  }

  // a hollow: a button that waits
  float q=k.g,in_=clamp(q*uPx+.5,0.,1.);
  if(q>-8.){
    vec2 n=cr/max(length(cr),1e-3);
    c*=mix(1.,.80-.34*exp(-max(q,0.)/3.2)*max(-dot(n,l),0.)-.10*exp(-max(q,0.)/6.),in_);
    c+=skin*light*(exp(-pow((q+.8)/.75,2.))*max(dot(n,l),0.)*.55+exp(-pow((q-.8)/.8,2.))*max(dot(n,l),0.)*.35);
  }
  // the weld: overlapping drops of metal, as wide as each part of the day
  if(uWeld.w>0.&&uWeld.y>uWeld.x+1.){
    vec2 w=vec2(p.x-uWeld.x,(p.y-uWeld.z)/uWeld.w);float end=uWeld.y-uWeld.x,ex=max(max(-w.x,w.x-end),0.)/uWeld.w,s2=w.y*w.y+ex*ex,s1=sqrt(s2);
    c*=1.-.42*uLit*exp(-pow(max(length(vec2(ex,w.y-.28))-.9,0.)*2.6,2.));
    float on=clamp((1.-s1)*uWeld.w*uPx+.5,0.,1.);
    if(on>0.){
      float z=sqrt(max(1.-s2,0.)),ph=(w.x-z*uWeld.w*.95)/(uWeld.w*.60),f=fract(ph),id=floor(ph);
      float seg=mix(mix(56.,17.,smoothstep(-5.,5.,p.x-uBands.x)),134.,smoothstep(-5.,5.,p.x-uBands.y));
      vec3 n=normalize(vec3((.5-f)*.95,w.y*1.05,.30+z));vec3 L=normalize(vec3(l*.95,.62));
      float lam=max(dot(n,L),0.),sp=pow(max(dot(reflect(-L,n),vec3(0,0,1)),0.),26.);
      vec3 m=film(seg+(f-.5)*9.+(rnd(vec2(id,3.))-.5)*7.)*(.16+1.15*lam)+vec3(1.,.98,.94)*sp*.75;
      m*=.52+.48*smoothstep(0.,.20,f);
      c=mix(c,m*uLit+ember((h.r-.55)*1.5),on);
    }
  }
  // the plate itself glows only where it is very hot
  c+=ember((h.r-1.12)*1.5)*smoothstep(-26.,0.,d)*.8;
  // letters and buttons
  if(d>-4.){
    float cover=clamp(d*uPx+.5,0.,1.),lift=clamp(k.b,0.,1.);
    vec2 n=gr/max(length(gr),1e-3);
    float face=dot(n,l),lip=exp(-pow((d+.75)/.7,2.));
    c+=vec3(1.)*lip*(.25+.75*lift)*.62*max(face,0.)*light;
    // cut through, one looks at the side of the plate, and past it into the dark
    float d2=ty(p-uTilt*k.a*lift).r,past=clamp(d2*uPx+.5,0.,1.);
    float red=smoothstep(.55,1.05,h.r);
    vec3 side=skin*light*(.10+.62*max(face,0.))*(1.-.8*red)+ember((h.r-.62)*1.45);
    vec3 dark=vec3(.0062,.006,.0072)+ember((h.r-.62)*1.45)*.30*exp(-max(d2,0.)/2.6)+ember((h.r-1.06)*1.5);
    vec3 cutThrough=mix(side,dark,past);
    vec3 engraved=skin*light*.125+.010+skin*light*.16*exp(-max(d,0.)/1.1)*max(face,0.);
    c=mix(c,mix(engraved,cutThrough,lift),cover);
  }
  if(uArc.w>0.)c+=uArc.w*vec3(1.5,1.28,.95)*exp(-dot(p-uArc.xy,p-uArc.xy)/(uArc.z*uArc.z*.55));
  c=c/(1.+max(c-.80,0.)*.62);
  c=pow(max(c,0.),vec3(1./2.2));c+=(rnd(gl_FragCoord.xy)-.5)*.010;o=vec4(c,1.);
}`;

class Scene {
  constructor(stage) {
    this.stage = stage;
    const gl = (this.gl = new GL($('#plate'), { alpha: false }));
    this.ok = !!gl.g;
    if (!this.ok) return void stage.classList.add('flat');
    const g = gl.g;
    gl.canvas.addEventListener('webglcontextlost', () => stage.classList.add('flat'));
    this.shape = gl.program(SHAPE, STAMP);
    this.point = gl.program(POINT, STAMP);
    this.spread = gl.program(SPREAD);
    this.plate = gl.program(PLATE);
    this.letters = new Letters(gl, '700 expanded $ "Anek Latin"');
    // the skin's colours, and the grooves of the brush
    this.film = gl.texture();
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA16F, 256, 1, 0, g.RGBA, g.FLOAT, oxide());
    const GW = 2048,
      GH = 64,
      grain = new Uint8Array(GW * GH);
    let seed = 7;
    const any = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
    for (let x = 0; x < GW; x++) {
      const own = any();
      let walk = any();
      for (let y = 0; y < GH; y++) {
        walk = walk * 0.94 + any() * 0.28;
        grain[y * GW + x] = clamp(128 + (own * 0.5 + walk * 0.4) * 80, 0, 255);
      }
    }
    this.grain = gl.texture(g.LINEAR_MIPMAP_LINEAR);
    g.pixelStorei(g.UNPACK_ALIGNMENT, 1);
    g.texImage2D(g.TEXTURE_2D, 0, g.R8, GW, GH, 0, g.RED, g.UNSIGNED_BYTE, grain);
    g.generateMipmap(g.TEXTURE_2D);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.REPEAT);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.MIRRORED_REPEAT);
    this.sharp = new Sharpness([1, 1.4, 1.8, 2.2, 3], devicePixelRatio >= 2 ? 3 : 1, () => this.size());
    this.mid = { x: new Spring(0, 0.9, 0.9), y: new Spring(0, 0.9, 0.9) };
    this.turn = new Spring(0.6, 0.8, 0.85);
    this.tilt = { x: new Spring(0, 1.5, 0.62), y: new Spring(-1, 1.5, 0.62) };
    this.lit = 1;
    this.base = [0, 0, 9]; // thickness before and after the front, and how much it drifts by itself
    this.front = [0, 0, 4000, 60];
    this.pulse = 0;
    this.fire = [300, 340, 0];
    this.weld = [0, 0, 0, 0];
    this.bands = [0, 0];
    this.arc = [0, 0, 1, 0];
    this.growth = 82;
    this.reach = 1.05;
    this.cool = 0.95;
    this.fade = 0.5;
    this.ops = [];
    this.spots = [];
    new ResizeObserver(() => this.size()).observe(stage);
    this.size();
    onDraw((t) => this.draw(t));
  }
  size() {
    const w = this.stage.clientWidth,
      h = this.stage.clientHeight;
    if (!w || !h) return;
    const d = Math.min(this.sharp?.scale ?? 2, Math.max(1, devicePixelRatio)),
      changed = w !== this.w || h !== this.h;
    Object.assign(this, { w, h, d });
    const c = this.gl.canvas;
    c.width = Math.round(w * d);
    c.height = Math.round(h * d);
    this.type?.free();
    // the letters are kept as distances, so they stay sharp from fewer pixels
    const k = Math.min(d, 2);
    this.type = this.gl.target(Math.round(w * k), Math.round(h * k));
    if (changed) {
      this.heat?.forEach((t) => t.free());
      this.grid = [Math.round(w / 3), Math.round(h / 3)];
      this.heat = [this.gl.target(...this.grid), this.gl.target(...this.grid)];
      this.wipe();
      this.onSize?.();
    }
  }
  /** Cold everywhere. */
  wipe() {
    const g = this.gl.g;
    for (const t of this.heat) {
      this.gl.into(t);
      g.clearBufferfv(g.COLOR, 0, [0, 0, 0, 1]);
    }
  }
  /** Before the plate is drawn: nothing on it. */
  clear() {
    this.ops.length = this.spots.length = 0;
    this.arc[3] = 0;
  }
  /**
   * Letters on the plate, their middle at x, y. t melts the text a into b. show: 0 closed, 1 all there; it may be
   * a function of the place of a letter. lift: 0 engraved, 1 cut through. warm: how hot they are (1 glows), rate: how fast
   * they get there. fat: how much they swell, in pixels.
   */
  word({ a, b = a, t = 0, x, y, size, lift = 1, show = 1, warm = 0, rate = 4, fat = 0 }) {
    const L = this.letters,
      A = L.row(a),
      B = L.row(b),
      n = Math.max(a.length, b.length),
      wide = lerp(A.w, B.w, t) * size,
      k = size / L.size,
      base = y + size * 0.345, // half the height of a capital letter
      none = [0, 0, 1, 1],
      out = [0, 0, 0, 0];
    const slot = (text, row, i) => (i < text.length ? row.x[i] : row.w * (0.5 + (i - (n - 1) / 2) / Math.max(1, n - 1)));
    const cut = (text, i) => (i < text.length && text[i] !== ' ' ? L.get(text[i]) : null);
    for (let i = 0; i < n; i++) {
      const ca = cut(a, i),
        cb = cut(b, i);
      if (!ca && !cb) continue;
      const xm = x - wide / 2 + lerp(slot(a, A, i) * size + (wide - A.w * size) / 2, slot(b, B, i) * size + (wide - B.w * size) / 2, t),
        seen = typeof show === 'function' ? show(xm, y, i) : show;
      if (seen <= 0.002) continue;
      const half = (Math.max(ca?.w || 0, cb?.w || 0) / 2 + 24) * k + fat,
        melt = ca === cb ? 0 : t;
      this.ops.push({
        uAt: [xm - half, base - 116 * k - fat, xm + half, base + 52 * k + fat],
        uMid: [xm, base],
        uA: ca ? ca.box : none,
        uAo: ca ? [...ca.at, 0, k] : out,
        uB: cb ? cb.box : none,
        uBo: cb ? [...cb.at, 0, k] : out,
        uBox: out,
        // halfway from one figure to the next the metal swells a little, so that no thin part breaks off
        uHow: [melt, fat + melt * (1 - melt) * size * 0.05 - (1 - seen) * size * 0.115, lift, size],
        deep: clamp(size * 0.034, 1.1, 5.4),
        warm: typeof warm === 'function' ? warm(xm, y, i) : warm,
        rate,
      });
    }
    return wide;
  }
  /** A plate with round corners: lift under 0 is a hollow. w and h are half its size. */
  box({ x, y, w, h, r, lift = 1, show = 1, warm = 0, rate = 4, deep = 4 }) {
    if (show <= 0.002) return;
    const none = [0, 0, 0, 0];
    this.ops.push({ uAt: [x - w - 18, y - h - 18, x + w + 18, y + h + 18], uMid: [0, 0], uA: none, uB: none, uAo: none, uBo: none, uBox: [x, y, w, h], uHow: [0, -(1 - show) * Math.min(w, h), lift, Math.min(r, w, h)], deep, warm, rate });
  }
  /** Heat at one point. */
  flame(x, y, r, warm, rate) {
    this.spots.push([x, y, r, warm, rate]);
  }
  /** The same with a light of its own. */
  torch(x, y, r, bright) {
    this.flame(x, y, r, 2.1, 16);
    this.arc = [x, y, r * 0.62, bright];
  }
  /** Heat goes on: it spreads, it cools, the skin grows where it is hot and slowly thins again. */
  step(t, dt) {
    if (this.gl.lost || !this.w) return;
    for (const k of [this.mid.x, this.mid.y, this.turn, this.tilt.x, this.tilt.y]) k.step(dt);
    const { gl, w, h } = this,
      g = gl.g;
    const run = (to, from, step, go) => {
      gl.into(to);
      this.spread.use({ uTex: { tex: from.tex, unit: 0 }, uStep: step, uGo: go });
      gl.quad();
    };
    g.disable(g.BLEND);
    const [a, b] = this.heat,
      wide = Math.sqrt(dt * 60);
    run(b, a, [(this.reach * wide) / a.w, 0], [Math.exp(-dt * this.cool), 0, 0, 0]);
    run(a, b, [0, (this.reach * wide) / a.h], [Math.exp(-dt * this.cool), 1 - Math.exp(-dt * 9), 1 - Math.exp(-dt * this.fade), 0]);
    g.enable(g.BLEND);
    g.blendEquation(g.FUNC_ADD);
    g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA);
    g.colorMask(true, false, false, false);
    const res = [w, h];
    this.shape.use({ uRes: res, uSize: [this.letters.W, this.letters.H], uTex: { tex: this.letters.tex, unit: 0 } });
    for (const o of this.ops) if (o.warm > 0) this.one(o, [o.warm, 1 - Math.exp(-dt * o.rate), 0]);
    this.point.use({ uRes: res });
    for (const [x, y, r, warm, rate] of this.spots) {
      this.point.use({ uAt: [x - r * 2.6, y - r * 2.6, x + r * 2.6, y + r * 2.6], uSpot: [x, y, r, 0], uWarm: [warm, 1 - Math.exp(-dt * rate), 0] });
      g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    }
    g.colorMask(true, true, true, true);
    g.disable(g.BLEND);
  }
  one(o, warm) {
    const { uAt, uMid, uA, uB, uAo, uBo, uBox, uHow } = o;
    this.shape.use({ uAt, uMid, uA, uB, uAo, uBo, uBox, uHow, uWarm: warm });
    this.gl.g.drawArrays(this.gl.g.TRIANGLE_STRIP, 0, 4);
  }
  draw(t) {
    const { gl, w, h } = this,
      g = gl.g;
    if (gl.lost || !w) return;
    gl.into(this.type);
    g.clearBufferfv(g.COLOR, 0, [-60, -60, 0, 0]);
    g.enable(g.BLEND);
    g.blendEquation(g.MAX);
    g.blendFunc(g.ONE, g.ONE);
    this.shape.use({ uRes: [w, h], uSize: [this.letters.W, this.letters.H], uTex: { tex: this.letters.tex, unit: 0 } });
    for (const o of this.ops) this.one(o, [0, 0, o.deep]);
    g.disable(g.BLEND);
    g.blendEquation(g.FUNC_ADD);
    gl.into(null);
    this.plate.use({
      uRes: [w, h],
      uPx: this.d,
      uT: still.matches ? 0 : t,
      uC: [this.mid.x.v, this.mid.y.v],
      uTurn: this.turn.v,
      uLit: this.lit,
      uBase: this.base,
      uFront: this.front,
      uPulse: this.pulse,
      uFire: this.fire,
      uTilt: [this.tilt.x.v, this.tilt.y.v],
      uWeld: this.weld,
      uBands: this.bands,
      uArc: this.arc,
      uGrowth: this.growth,
      uGrid: this.grid,
      uType: { tex: this.type.tex, unit: 0 },
      uHeat: { tex: this.heat[0].tex, unit: 1 },
      uFilm: { tex: this.film, unit: 2 },
      uGrain: { tex: this.grain, unit: 3 },
    });
    gl.quad();
  }
}
