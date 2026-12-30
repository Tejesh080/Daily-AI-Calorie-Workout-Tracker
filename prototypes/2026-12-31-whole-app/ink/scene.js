'use strict';
/* global GL, rgb */
/* eslint-disable @typescript-eslint/no-unused-vars -- plain scripts on one page: the next one uses these names */
// Ink on water. A point of the screen is followed backwards through everything that was done to the ink since
// (drops that pushed it aside, combs that were pulled through it) until it is back in the flat layers it came from.
// Nothing is drawn twice and no line is ever blurred: however much it is stirred, every colour keeps its area.

const MAX_OPS = 34,
  MAX_BANDS = 24;
const DROP = 0,
  COMB = 1,
  WAVE = 2,
  PULL = 3; // a comb that is on its way: it only moved the ink behind it

const INK_FRAG = `
#define N ${MAX_OPS}
#define B ${MAX_BANDS}
uniform vec2 uSize,uPull;uniform float uPx,uT,uDetail,uPeriod,uFloat,uFlip,uSplit,uLines,uCurve;
uniform vec4 uA[N],uC[N],uBand[B];uniform vec3 uMix[B],uClear,uVein;uniform int uN,uFrom[2],uTo[2];
uniform sampler2D uStir,uLine;
in vec2 vUv;out vec4 o;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
// how much of a stripe that is on from 0 to d in every whole step lies between two places
float upTo(float x,float d){return floor(x)*d+min(fract(x),d);}
float part(float lo,float hi,float from,float to){float w=max(hi-lo,1e-5);return(upTo(hi-from,to-from)-upTo(lo-from,to-from))/w;}
vec3 layers(int s,float y,float w){
  float lo=y-w*.5,hi=y+w*.5;int from=uFrom[s],to=uTo[s];
  float top=from<to?uBand[from].x:1e6;
  vec3 c=uClear;
  if(uLines>.001)c=mix(uClear,uVein,part(lo/uPeriod,hi/uPeriod,0.,min(.9,uLines/uPeriod)));
  c*=clamp(top-lo,0.,w)/w;
  for(int i=from;i<to;i++){
    float t0=max(lo,uBand[i].x),t1=min(hi,i+1<to?uBand[i+1].x:1e6);
    if(t1<=t0)continue;
    float a=(t0-uBand[i].x)/uPeriod,b=(t1-uBand[i].x)/uPeriod,d=uDetail;
    float white=part(a,b,.30-.05*d,.30)+part(a,b,.62,.62+.05*d),second=part(a,b,.30,.30+.32*d),third=part(a,b,.82-.09*d,.82);
    vec3 main=uBand[i].yzw;
    c+=(main*max(0.,1.-white-second-third)+uVein*white+uMix[i]*second+mix(main,vec3(.02,.02,.05),.45)*third)*(t1-t0)/w;
  }
  return c;
}
void main(){
  vec2 q=vec2(vUv.x,1.-vUv.y)*uSize,p=q+texture(uStir,vUv).xy;
  p+=uFloat*vec2(sin(q.y*.011+uT*.55+sin(q.x*.009+uT*.31)*1.6),sin(q.x*.013-uT*.47+sin(q.y*.008-uT*.27)*1.6));
  vec2 a=dFdx(p)*uPx,b=dFdy(p)*uPx;
  float px=1./uPx;
  vec3 col=vec3(0);float left=1.;
  for(int i=0;i<uN;i++){
    vec4 A=uA[i],C=uC[i];
    if(A.w<.5){
      vec2 d=p-A.xy;float r2=A.z*A.z,l2=dot(d,d);
      if(C.w<.5){
        float l=sqrt(l2);vec2 n=d/max(l,1e-3);
        float g=max(length(vec2(dot(n,a),dot(n,b)))*px,1e-4),cov=clamp(.5-(l-A.z)/g,0.,1.);
        col+=left*cov*C.rgb;left*=1.-cov;if(left<.004)break;
      }
      l2=max(l2,r2*1.0006+.05);
      float k=sqrt(1.-r2/l2),e=r2/(l2*l2*k);
      a=a*k+d*e*dot(d,a);b=b*k+d*e*dot(d,b);p=A.xy+d*k;
    }else{
      vec2 n=A.xy,m=vec2(-n.y,n.x);float s=dot(n,p)+A.z,f,df;
      if(A.w>1.5&&A.w<2.5){f=C.x*sin(s*C.y);df=C.x*C.y*cos(s*C.y);}
      else{
        float u=s/C.y,v=fract(u)-.5,side=C.w>.5&&mod(floor(u),2.)>.5?-1.:1.,e=exp(-abs(v)*C.z);
        f=C.x*side*(e-exp(-.5*C.z));df=-C.x*side*e*sign(v)*C.z/C.y;
        if(A.w>2.5){ // only behind the comb
          float x=clamp((uPull.x+uPull.y-p.y)/(2.*uPull.y),0.,1.),w=x*x*(3.-2.*x),dw=-6.*x*(1.-x)/(2.*uPull.y);
          a-=m*f*dw*a.y;b-=m*f*dw*b.y;f*=w;df*=w;
        }
      }
      a-=m*df*dot(n,a);b-=m*df*dot(n,b);p-=m*f;
    }
  }
  if(left>.004){
    float y=p.y;vec2 g=vec2(a.y,b.y);
    if(uCurve>.001){vec2 L=texture(uLine,vec2(clamp(p.x/uSize.x,0.,1.),.5)).xy*uCurve;y-=L.x;g-=L.y*vec2(a.x,b.x);}
    float w=max(length(g)*px,1e-4);
    if(uFlip>.5)y=2.*uBand[uFrom[0]].x-y;
    vec3 c;
    if(uSplit>9e3)c=layers(0,y,w);
    else{float x=clamp(.5+(p.x-uSplit)/max(length(vec2(a.x,b.x))*px,1e-4),0.,1.);c=x<=0.?layers(0,y,w):x>=1.?layers(1,y,w):mix(layers(0,y,w),layers(1,y,w),x);}
    col+=left*c;
  }
  // pigment: a little grain, and the slow light of the water
  float n=hash(floor(q*uPx))-.5,sh=sin(q.x*.006+q.y*.004+uT*.21)+sin(q.y*.007-q.x*.003-uT*.17);
  col*=1.+n*.03+sh*.010*min(uFloat,1.);
  o=vec4(pow(max(col,0.),vec3(1./2.2)),1);
}`;

const STIR_FRAG = `
uniform sampler2D uOld;uniform vec2 uSize,uAt,uBy;uniform float uR,uKeep;in vec2 vUv;out vec4 o;
void main(){vec2 p=vec2(vUv.x,1.-vUv.y)*uSize;float d=length(p-uAt)/uR;vec2 s=uBy*exp(-d*d*1.6),q=p-s;
  o=vec4((texture(uOld,vec2(q.x/uSize.x,1.-q.y/uSize.y)).xy-s)*uKeep,0,1);}`;

class Ink {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = new GL(canvas);
    const g = this.gl.g;
    this.ok = !!g;
    this.clear = rgb('#DCE7F2');
    this.vein = rgb('#F8FAFF');
    this.sets = [[], []]; // layers of ink: { y: where it begins, main, mix }
    // the newest first: `drops` lie on top, then the ink was combed, and `old` was there before the comb
    Object.assign(this, { flip: 0, split: 1e4, detail: 1, period: 46, lines: 0, curve: 0, float: 1, pull: [0, 70], drops: [], combs: [], old: [], wet: 0 });
    this.a = new Float32Array(MAX_OPS * 4);
    this.c = new Float32Array(MAX_OPS * 4);
    this.band = new Float32Array(MAX_BANDS * 4);
    this.mix = new Float32Array(MAX_BANDS * 3);
    if (!g) return void (this.pen = canvas.getContext('2d'));
    this.main = this.gl.program(INK_FRAG);
    this.stirrer = this.gl.program(STIR_FRAG);
    this.line = this.gl.texture();
    this.setLine(new Array(64).fill(0), 390);
  }
  size(w, h, px) {
    this.w = w;
    this.h = h;
    this.canvas.width = Math.round(w * px);
    this.canvas.height = Math.round(h * px);
    if (!this.ok) return;
    if (this.still) for (const t of this.still) t.free();
    this.still = [0, 1].map(() => this.gl.target(Math.ceil(w / 3), Math.ceil(h / 3)));
    this.calm();
  }
  /** Forgets all stirring. */
  calm() {
    const g = this.gl.g;
    for (const t of this.still) {
      this.gl.into(t);
      g.clearColor(0, 0, 0, 1);
      g.clear(g.COLOR_BUFFER_BIT);
    }
    this.wet = 0;
  }
  /** A finger goes through the ink. */
  stir(x, y, dx, dy, r = 70) {
    this.strokes ??= [];
    this.strokes.push([x, y, dx, dy, r]);
    this.wet = 9;
  }
  /** The edge of the ink as a line over the whole width: how far below its level it is at every place. */
  setLine(ys, w) {
    this.ys = ys;
    if (!this.ok) return;
    const g = this.gl.g,
      n = ys.length,
      d = new Float32Array(n * 2);
    ys.forEach((y, i) => {
      d[i * 2] = y;
      d[i * 2 + 1] = ((ys[Math.min(n - 1, i + 1)] - ys[Math.max(0, i - 1)]) / (Math.min(n - 1, i + 1) - Math.max(0, i - 1))) * (n / w);
    });
    g.bindTexture(g.TEXTURE_2D, this.line);
    g.texImage2D(g.TEXTURE_2D, 0, g.RG16F, n, 1, 0, g.RG, g.FLOAT, d);
  }
  draw(t, dt) {
    if (!this.w) return;
    if (!this.ok) return this.plain();
    const g = this.gl.g,
      size = [this.w, this.h];
    if (this.wet > 0) {
      this.wet -= dt;
      for (const [x, y, dx, dy, r] of [...(this.strokes || []), [0, 0, 0, 0, 1]]) {
        const [from, to] = this.still;
        this.gl.into(to);
        this.stirrer.use({ uOld: { tex: from.tex, unit: 0 }, uSize: size, uAt: [x, y], uBy: [dx, dy], uR: r, uKeep: r === 1 ? Math.exp(-dt / 2.6) : 1 });
        this.gl.quad();
        this.still = [to, from];
      }
      this.strokes = [];
      if (this.wet <= 0) this.calm();
    }
    // the newest first: that is the order in which a point goes back
    let n = 0;
    const op = (a, c) => {
      if (n >= MAX_OPS) return;
      this.a.set(a, n * 4);
      this.c.set(c, n++ * 4);
    };
    const drop = (d) => d.r > 0.4 && op([d.x, d.y, d.r, DROP], [...(d.c || [0, 0, 0]), d.c ? 0 : 1]);
    this.drops.forEach(drop);
    for (const [kind, nx, ny, at, amp, gap, sharp = 0, both = 0] of this.combs) if (Math.abs(amp) > 0.15) op([nx, ny, at, kind], [amp, gap, sharp, both]);
    this.old.forEach(drop);
    let k = 0;
    const from = [0, 0],
      to = [0, 0];
    this.sets.forEach((set, i) => {
      from[i] = k;
      for (const b of set) {
        if (k >= MAX_BANDS) break;
        this.band.set([b.y, ...b.main], k * 4);
        this.mix.set(b.mix, k * 3);
        k++;
      }
      to[i] = k;
    });
    this.gl.into(null);
    this.main.use({
      uSize: size,
      uPx: this.canvas.width / this.w,
      uT: t,
      uDetail: this.detail,
      uPeriod: this.period,
      uLines: this.lines,
      uFloat: this.float,
      uFlip: this.flip,
      uSplit: this.split,
      uCurve: this.curve,
      uPull: this.pull,
      uClear: this.clear,
      uVein: this.vein,
      uA: { list: 4, data: this.a },
      uC: { list: 4, data: this.c },
      uBand: { list: 4, data: this.band },
      uMix: { list: 3, data: this.mix },
      uStir: { tex: this.still[0].tex, unit: 0 },
      uLine: { tex: this.line, unit: 1 },
    });
    const at = (this.at ??= Object.fromEntries(['uN', 'uFrom', 'uTo'].map((x) => [x, g.getUniformLocation(this.main.p, x)])));
    g.uniform1i(at.uN, n);
    g.uniform1iv(at.uFrom, from);
    g.uniform1iv(at.uTo, to);
    this.gl.quad();
  }
  /** Without the graphics chip: the same layers and drops, only never stirred. */
  plain() {
    const c = this.pen,
      k = this.canvas.width / this.w,
      css = (v) => `rgb(${v.map((x) => Math.round(255 * Math.pow(Math.max(0, x), 1 / 2.2)))})`;
    c.setTransform(k, 0, 0, k, 0, 0);
    c.fillStyle = css(this.clear);
    c.fillRect(0, 0, this.w, this.h);
    this.sets.forEach((set, i) => {
      const from = i ? this.split : 0,
        to = i ? this.w : Math.min(this.w, this.split);
      if (to <= from) return;
      for (const b of set) {
        const y = this.flip ? 2 * set[0].y - b.y : b.y;
        c.fillStyle = css(b.main);
        if (this.flip) c.fillRect(from, 0, to - from, y * 0.8); // the combs would have drawn it up from the words
        else if (this.curve > 0.01) {
          c.beginPath();
          c.moveTo(0, this.h);
          this.ys.forEach((v, j, all) => c.lineTo((j / (all.length - 1)) * this.w, y + v * this.curve));
          c.lineTo(this.w, this.h);
          c.fill();
        } else c.fillRect(from, y, to - from, this.h);
      }
    });
    for (const d of [...this.drops, ...this.old].reverse()) {
      if (!d.c || d.r < 0.4) continue;
      c.fillStyle = css(d.c);
      c.beginPath();
      c.arc(d.x, d.y, d.r, 0, 7);
      c.fill();
    }
  }
}
