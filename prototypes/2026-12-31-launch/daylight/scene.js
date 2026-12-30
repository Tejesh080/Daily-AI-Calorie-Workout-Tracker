'use strict';
/* global $, clamp, ease, everyFrame, GL, lerp, onDraw, rgb, Sharpness, Spring, still, tween */
/* eslint-disable @typescript-eslint/no-unused-vars, @typescript-eslint/no-unused-expressions -- plain scripts on one page: the next one uses these names */
// A sheet of paper in the sun, and glass on top of it. Sizes are page pixels, y goes down.

/**
 * One hour for each step. shade: the colour of the paper out of the sun, lit: in the sun (as light, 1 is white).
 * dir: how far the sun goes sideways for each pixel it falls. win: where the light of the window lies
 * (middle in parts of the page, half width and half height in pixels, turn). soft: how blurred its edge is.
 */
const DAY = {
  night: { shade: [0.045, 0.075, 0.13], lit: [0.06, 0.1, 0.17], dir: [1.5, 0.4], win: [-0.9, 0.4, 120, 420, 0.5], soft: 16 },
  launch: { shade: [0.2, 0.32, 0.5], lit: [1.14, 0.86, 0.54], dir: [1.2, 0.62], win: [0.42, 0.5, 150, 460, 0.42], soft: 8 },
  welcome: { shade: [0.33, 0.46, 0.61], lit: [1.12, 0.96, 0.73], dir: [1, 0.78], win: [0.56, 0.36, 168, 420, 0.36], soft: 9 },
  sex: { shade: [0.42, 0.54, 0.67], lit: [1.09, 0.99, 0.82], dir: [0.82, 0.86], win: [0.5, 0.52, 176, 380, 0.28], soft: 10 },
  age: { shade: [0.49, 0.61, 0.73], lit: [1.07, 1.01, 0.88], dir: [0.52, 0.92], win: [0.56, 0.5, 190, 360, 0.17], soft: 11 },
  height: { shade: [0.55, 0.67, 0.78], lit: [1.06, 1.03, 0.95], dir: [0.12, 0.74], win: [0.5, 0.52, 200, 350, 0.04], soft: 12 },
  weight: { shade: [0.51, 0.62, 0.72], lit: [1.07, 1.01, 0.88], dir: [-0.42, 0.86], win: [0.46, 0.5, 192, 360, -0.14], soft: 11 },
  goal: { shade: [0.41, 0.52, 0.64], lit: [1.11, 0.96, 0.73], dir: [-0.78, 0.86], win: [0.5, 0.5, 176, 380, -0.27], soft: 10 },
  week: { shade: [0.28, 0.41, 0.55], lit: [1.15, 0.84, 0.48], dir: [-1.05, 0.72], win: [0.52, 0.54, 160, 430, -0.38], soft: 9 },
  food: { shade: [0.15, 0.26, 0.41], lit: [1.17, 0.6, 0.26], dir: [-1.4, 0.52], win: [0.6, 0.5, 112, 480, -0.5], soft: 7 },
  target: { shade: [0.6, 0.7, 0.8], lit: [1.06, 1.04, 0.97], dir: [0.55, 0.8], win: [0.6, 0.3, 210, 330, 0.24], soft: 12 },
};

const LIB = `
uniform vec2 uRes; uniform float uT; uniform vec4 uG[4]; uniform vec2 uCut[4]; uniform vec2 uGp; uniform vec2 uSun; uniform float uLift,uSoft;
uniform vec4 uWin; uniform vec2 uTurn; uniform sampler2D uTree;
const float IOR=1.52;
float sdBox(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float gsd(vec2 p){float d=1e4;for(int i=0;i<4;i++)if(uG[i].z>1.)d=smin(d,sdBox(p-uG[i].xy,uG[i].zw,min(uGp.x,min(uG[i].z,uG[i].w))),20.);return d;}
float gh(vec2 p){ // how high the glass stands here; each piece has its own height and its own round edge
  float d=1e4,ws=1e-6;vec3 c=vec3(0);
  for(int i=0;i<4;i++)if(uG[i].z>1.){
    vec2 q=p-uG[i].xy;float m=min(uG[i].z,uG[i].w),a=sdBox(q,uG[i].zw,min(uGp.x,m)),w=exp(-clamp(a,-24.,60.)/6.);
    vec2 k=min(uCut[i],vec2(m*1.4,m*.9));float j=1.-clamp(-sdBox(q,uG[i].zw,m)/min(k.y*2.4,m),0.,1.);
    d=smin(d,a,20.);c+=w*vec3(k,1.-j*j);ws+=w;}
  if(d>=0.)return 0.;c/=ws;
  float x=clamp(-d/c.y,0.,1.),e=pow(1.-pow(1.-x,2.3),1./2.3);
  return c.x*(e*(1.-uGp.y)+uGp.y*c.z);
}
vec3 gn(vec2 p){const float e=.8;return normalize(vec3(gh(p-vec2(e,0))-gh(p+vec2(e,0)),gh(p-vec2(0,e))-gh(p+vec2(0,e)),2.*e));}
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float edge(float a,float b,float x){return smoothstep(a-uSoft,a+uSoft,x)*(1.-smoothstep(b-uSoft,b+uSoft,x));}
float daylight(vec2 p){ // the sun through a window with two panes across and three down, and a tree outside
  vec2 q=p-uWin.xy*uRes;q=vec2(q.x*uTurn.x+q.y*uTurn.y,q.y*uTurn.x-q.x*uTurn.y*.35);
  float m=edge(-uWin.z,uWin.z,q.x)*edge(-uWin.w,uWin.w,q.y);
  float bar=9.;m*=1.-edge(-bar,bar,q.x)*.94;
  float r=uWin.w*.3333;m*=1.-(edge(-r-bar,-r+bar,q.y)+edge(r-bar,r+bar,q.y))*.94;
  // a neem tree outside: one twig near the glass, one further away, both in the wind
  float o=uTurn.y<0.?-1.:1.;vec2 a=vec2((q.x-uWin.z*o)*o,q.y+uWin.w*.78);
  float w=.055*sin(uT*.61)+.020*sin(uT*1.37+a.y*.013)+.010*sin(uT*2.3-a.x*.02);
  vec2 n=vec2(a.x*cos(w)-a.y*sin(w),a.x*sin(w)+a.y*cos(w));
  float t=texture(uTree,vec2(1.+n.x/330.,n.y/330.)).r;
  vec2 b=vec2((q.x+uWin.z*o)*-o,q.y-uWin.w*.05);w=.040*sin(uT*.47+2.)+.016*sin(uT*1.13+b.y*.01);
  n=vec2(b.x*cos(w)-b.y*sin(w),b.x*sin(w)+b.y*cos(w));
  t=1.-(1.-t*.74)*(1.-texture(uTree,vec2(1.+n.x/430.,n.y/430.)).g*.5);
  return m*(1.-t)*(.94+.06*sin(uT*.27));
}
`;
const BENT = `
layout(location=0) in vec2 aP; uniform float uIor; uniform vec4 uBox; out vec2 vO,vN; out float vIn,vW;
void main(){
  // sun in through the round top, out through the flat base, down to the paper
  vec2 p=mix(uBox.xy,uBox.zw,aP);float h=gh(p);vec3 L=normalize(vec3(uSun,-1.)),n=gn(p),r=refract(L,n,1./uIor);
  vec2 q=p+r.xy/max(-r.z,.05)*h;vec3 s=refract(r,vec3(0,0,1),uIor);if(dot(s,s)<.1)s=vec3(r.xy*2.,-.3);
  vN=q+s.xy/max(-s.z,.14)*uLift;vO=p;vIn=h>0.?1.:0.;vW=daylight(p+uSun*uLift);
  vec2 c=vN/uRes*2.-1.;gl_Position=vec4(c.x,-c.y,0,1);
}`;
const BENT_FS = `
in vec2 vO,vN; in float vIn,vW; out vec4 o; uniform vec3 uMask;
void main(){
  if(vIn<.98) discard;
  vec2 ax=dFdx(vO),ay=dFdy(vO),bx=dFdx(vN),by=dFdy(vN);
  float a=abs(ax.x*ay.y-ax.y*ay.x),b=abs(bx.x*by.y-bx.y*by.x);
  o=vec4(uMask*min(a/max(b,1e-4),7.)*vW,1.);
}`;
const BLUR = `
in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uStep;
void main(){vec3 c=texture(uTex,vUv).rgb*.26;for(int i=1;i<4;i++){float w=i==1?.21:i==2?.11:.05;c+=(texture(uTex,vUv+uStep*float(i)).rgb+texture(uTex,vUv-uStep*float(i)).rgb)*w;}o=vec4(c,1.);}`;
const STAMP = `uniform vec4 uAt,uCut; uniform vec2 uRes; out vec2 vUv;
void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);vUv=mix(uCut.xy,uCut.zw,q);vec2 p=(uAt.xy+uAt.zw*q)/uRes*2.-1.;gl_Position=vec4(p.x,-p.y,0,1);}`;
const STAMP_FS = `in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec4 uTo; uniform float uWhole;
void main(){vec4 t=texture(uTex,vUv);o=mix(t.r*uTo,vec4(t.rgb,1.)*uTo,uWhole);}`;
const PAGE = `
in vec2 vUv; out vec4 o;
uniform sampler2D uInk,uBent; uniform vec3 uShade,uSunC,uBlue,uBlack; uniform float uMag,uPx,uPress,uRays; uniform vec2 uSlip,uCutY; uniform vec4 uBands;
vec2 at(vec2 p){return vec2(p.x/uRes.x,1.-p.y/uRes.y);}
vec3 hue(float z){ // red to orange, yellow to green, blue to violet
  vec3 c=mix(vec3(1.,.05,.16),vec3(1.,.30,.03),smoothstep(0.,1.,z));
  c=mix(c,vec3(1.,.66,.02),smoothstep(.86,1.22,z));c=mix(c,vec3(.58,.80,.06),smoothstep(1.3,1.95,z));
  c=mix(c,vec3(.03,.56,.98),smoothstep(1.9,2.22,z));return mix(c,vec3(.22,.20,1.),smoothstep(2.3,3.,z));
}
vec3 light(vec2 p,bool through){
  float under=gsd(p-uSun*uLift),away=through?mix(1.,smoothstep(-34.,26.,under),.62):smoothstep(-6.,8.,under);
  vec3 k=texture(uBent,at(p)).rgb,hot=mix(uSunC,vec3(dot(uSunC,vec3(.33))),smoothstep(.6,3.,k.g)*.6);
  vec3 l=uSunC*daylight(p)*away+hot*k*(through?.55:.94);
  // sky light comes from everywhere, a little less next to the glass and far from the window
  float d=max(gsd(p),0.),sky=(through?1.10:1.-.30*exp(-d/5.)-.16*exp(-d/30.))*(1.05-.16*length((p-uRes*vec2(.5,.35))/uRes));
  l+=uShade*sky;
  // the sheet that slides in throws its shadow on the one below
  if(uSlip.y!=0.){float e=(uSlip.x-p.x)*uSlip.y;if(e>0.)l*=1.-.62*exp(-e/11.)-.25*exp(-e/60.);}
  // the glass bar takes the sun apart: three colours, as wide as their share
  if(uRays>0.){
    float wide=uRes.x-2.*uBands.y,y=p.y-uBands.x,x=(p.x-uRes.x*.5)/wide/(1.+max(y,0.)*.00030)+.5;
    float s=.012+max(y,0.)*.00012;
    float a=smoothstep(-s,s,x),e=1.-smoothstep(1.-s,1.+s,x);
    float z=x<uBands.z?x/uBands.z:x<uBands.w?1.+(x-uBands.z)/(uBands.w-uBands.z):2.+(x-uBands.w)/(1.-uBands.w);
    vec3 k=hue(z);
    // glass is never quite even: the light falls in fine streaks
    float f=vn(vec2(x*46.+sin(uT*.35)*.6,uT*.12+y*.004))*.55+vn(vec2(x*130.-uT*.10,y*.003+4.))*.45;
    float fall=smoothstep(0.,7.,y)*(exp(-max(y,0.)/210.)*.98+exp(-max(y,0.)/40.)*.34)*mix(.80,1.28,f);
    float seam=exp(-pow((x-uBands.z)/.004,2.))+exp(-pow((x-uBands.w)/.004,2.));
    float on=clamp(a*e*fall*uRays,0.,1.)*(1.-.35*seam);
    l=mix(l,uShade*.34+k*1.10,on);
  }
  return l;
}
vec3 paper(vec2 p,bool through){
  float g=vn(p*1.1)*.5+vn(p*2.7)*.5;
  // raking sun finds the grain
  float r=vn(p*1.7+uSun*.7)-vn(p*1.7-uSun*.7);
  vec3 a=vec3(.945,.945,.935)*(1.-.030*(g-.5)*2.+.020*r);
  vec4 k=texture(uInk,at(p));
  if(through){a=mix(a,uBlack,k.g);a=mix(a,uBlue,k.b);}
  else{float s=k.r*smoothstep(uCutY.x+3.,uCutY.x-3.,p.y);
    // printed with pressure: the edge of a letter catches the light
    float lip=texture(uInk,at(p+normalize(uSun+1e-4)*.9)).r-k.r;a*=1.-lip*uPress*(k.r>0.&&s<.5?1.:.4);a=mix(a,uBlack,s);}
  return a*light(p,through);
}
float lamp(vec2 q,vec2 b,float s){vec2 d=abs(q)-b+s;return 1.-smoothstep(-s,s,length(max(d,0.))+min(max(d.x,d.y),0.)-s*.5);}
void main(){
  vec2 p=vec2(gl_FragCoord.x,uRes.y*uPx-gl_FragCoord.y)/uPx;
  float d=gsd(p),cov=clamp(.5-d*uPx,0.,1.);
  vec3 c=vec3(0);
  if(cov<1.) c=paper(p,false);
  if(cov>0.){
    vec3 n=gn(p);float h=gh(p);
    // a lens enlarges around its own middle
    vec2 m=vec2(0);float ws=0.;
    for(int i=0;i<4;i++)if(uG[i].z>1.){float w=exp(-max(sdBox(p-uG[i].xy,uG[i].zw,min(uGp.x,min(uG[i].z,uG[i].w))),-30.)/9.);m+=uG[i].xy*w;ws+=w;}
    m/=max(ws,1e-5);
    vec3 g=vec3(0);
    for(int k=0;k<3;k++){
      float ior=IOR+(float(k)-1.)*.028;vec3 r=refract(vec3(0,0,-1),n,1./ior);
      vec2 q=p+r.xy/max(-r.z,.1)*(h+3.);q=m+(q-m)/uMag;
      vec3 s=paper(q,gsd(q)<2.);
      if(k==0)g.r=s.r;else if(k==1)g.g=s.g;else g.b=s.b;
    }
    float ct=n.z;vec2 away=normalize(uSun+1e-4);
    float to=dot(normalize(n.xy+1e-5),away),rim=smoothstep(.94,.30,ct);
    // a little of the light stays in the glass, more where the way through is long
    g*=exp(-vec3(.0060,.0026,.0018)*h/max(ct,.35))*.97;
    g*=1.-rim*(.30-.22*to);
    float F=.045+.955*pow(1.-ct,4.2);vec3 r=reflect(vec3(0,0,-1),n);
    // it mirrors the room, the bright window and a strip of sky
    vec3 room=mix(uShade*.62,uShade*1.25+uSunC*.35,smoothstep(-.5,.9,-dot(r.xy,away)));
    g=mix(g,room,F*.85);
    vec3 W=normalize(vec3(-away*1.9,1.)),U=normalize(cross(W,vec3(0,1,.2))),V=cross(U,W);
    float f=dot(r,W);
    if(f>0.){vec2 q=vec2(dot(r,U),dot(r,V))/f;g=mix(g,vec3(1.08),lamp(q,vec2(.20,.34),.05)*.9);}
    W=normalize(vec3(0.,-2.7,1.));U=vec3(1,0,0);V=cross(U,W);f=dot(r,W);
    if(f>0.){vec2 q=vec2(dot(r,U),dot(r,V))/f;g=mix(g,vec3(1.04),lamp(q,vec2(1.5,.10),.07)*.40);}
    // light that went in on one side gathers along the other
    g+=(uSunC*.75+.10)*rim*pow(max(to,0.),2.2)*(1.-smoothstep(.45,.15,ct))*.9;
    // the outline
    g*=1.-.42*smoothstep(1.9,.2,-d)*(.75-.45*to);
    c=mix(c,g,cov);
  }
  c=c/(1.+max(c-.90,0.)*.62);
  c=pow(max(c,0.),vec3(1./2.2));c+=(h21(gl_FragCoord.xy)-.5)*.009;o=vec4(c,1.);
}`;

class Scene {
  constructor(stage) {
    this.stage = stage;
    const gl = (this.gl = new GL($('#page'), { alpha: false }));
    this.ok = !!gl.g;
    if (!this.ok) return void stage.classList.add('flat');
    gl.canvas.addEventListener('webglcontextlost', () => stage.classList.add('flat'));
    const g = gl.g;
    this.bent = gl.program(LIB + BENT_FS, LIB + BENT);
    this.blur = gl.program(BLUR);
    this.stamp = gl.program(STAMP_FS, STAMP);
    this.page = gl.program(LIB + PAGE);
    // a fine net that carries the light through the glass
    const N = 132,
      v = new Float32Array((N + 1) ** 2 * 2),
      ix = new Uint32Array(N * N * 6);
    let k = 0;
    for (let y = 0; y <= N; y++) for (let x = 0; x <= N; x++) (v[k++] = x / N), (v[k++] = y / N);
    k = 0;
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const a = y * (N + 1) + x;
        ix.set([a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1], k);
        k += 6;
      }
    this.count = ix.length;
    this.net = g.createVertexArray();
    g.bindVertexArray(this.net);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
    g.bufferData(g.ARRAY_BUFFER, v, g.STATIC_DRAW);
    g.enableVertexAttribArray(0);
    g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, g.createBuffer());
    g.bufferData(g.ELEMENT_ARRAY_BUFFER, ix, g.STATIC_DRAW);
    g.bindVertexArray(null);
    this.sharp = new Sharpness([1, 1.35, 1.7, 2, 2.5], devicePixelRatio >= 2 ? 3 : 1, () => this.size());
    // four pieces of glass: the one that matters, a second one, and the two buttons
    const S = (hz, d) => new Spring(0, hz, d);
    this.glass = Array.from({ length: 4 }, () => ({ x: S(1.5, 0.82), y: S(1.5, 0.82), w: S(1.9, 0.62), h: S(1.9, 0.62), tall: S(1.6, 0.9), bevel: S(1.6, 1) }));
    this.shape = { r: S(1.6, 1), dome: S(1.6, 1), mag: S(1.6, 0.9) };
    [[0, 40, 30], [1, 18, 9], [2, 15, 11], [3, 15, 11]].forEach(([i, tall, bevel]) => (this.glass[i].tall.jump(tall), this.glass[i].bevel.jump(bevel)));
    this.now = structuredClone(DAY.night);
    this.sheets = [];
    this.slip = [0, 0];
    this.cut = 1e4;
    this.rays = 0;
    this.bands = [0, 24, 0.3, 0.7];
    this.blue = rgb('#1a30ff');
    this.black = rgb('#121216');
    this.tree = this.neem();
    new ResizeObserver(() => this.size()).observe(stage);
    this.size();
    everyFrame((t, dt) => this.step(t, dt));
    onDraw((t) => this.draw(t));
  }
  size() {
    const w = this.stage.clientWidth,
      h = this.stage.clientHeight;
    if (!w || !h) return;
    const d = Math.min(this.sharp?.scale ?? 2, Math.max(1, devicePixelRatio)),
      changed = w !== this.w || h !== this.h;
    Object.assign(this, { w, h, d });
    const c = this.gl.canvas,
      g = this.gl.g;
    c.width = Math.round(w * d);
    c.height = Math.round(h * d);
    for (const k of ['ink', 'caustic', 'caustic2']) this[k]?.free();
    this.ink = this.gl.target(c.width, c.height, g.RGBA8);
    this.caustic = this.gl.target(w, h);
    this.caustic2 = this.gl.target(w, h);
    if (changed) this.onSize?.();
  }
  /** A picture drawn once with the pen, `d` times as fine as the page. */
  picture(w, h, d, draw) {
    const c = document.createElement('canvas');
    c.width = Math.ceil(w * d);
    c.height = Math.ceil(h * d);
    const x = c.getContext('2d');
    x.fillStyle = '#000';
    x.fillRect(0, 0, c.width, c.height);
    x.scale(d, d);
    x.globalCompositeOperation = 'lighter';
    draw(x);
    const g = this.gl.g,
      tex = this.gl.texture(g.LINEAR_MIPMAP_LINEAR);
    g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, c);
    g.generateMipmap(g.TEXTURE_2D);
    return { tex, w, h };
  }
  /** The shadow of a neem twig: red as it falls from near, green the same one softer. */
  neem() {
    const { gl } = this,
      g = gl.g,
      S = 256;
    const leaf = (x, X, Y, turn, long) => {
      x.save();
      x.translate(X, Y);
      x.rotate(turn);
      x.beginPath();
      x.moveTo(0, 0);
      x.bezierCurveTo(long * 0.2, -long * 0.17, long * 0.62, -long * 0.2, long, long * 0.07);
      x.bezierCurveTo(long * 0.66, long * 0.13, long * 0.26, long * 0.11, 0, 0);
      x.fill();
      x.restore();
    };
    const twig = (x, X, Y, dir, bend, long, n) => {
      const step = long / n;
      x.beginPath();
      x.moveTo(X, Y);
      for (let i = 1; i <= n; i++) {
        dir += bend / n;
        X += Math.cos(dir) * step;
        Y += Math.sin(dir) * step;
        x.lineTo(X, Y);
        x.stroke();
        const size = long * 0.3 * (1 - 0.35 * Math.abs(i / n - 0.45)) * (i === n ? 0.9 : 1);
        if (i < n) for (const side of [-1, 1]) leaf(x, X, Y, dir + side * (0.95 - (0.42 * i) / n), size);
        else leaf(x, X, Y, dir, size);
        x.beginPath();
        x.moveTo(X, Y);
      }
    };
    const pic = this.picture(S, S, 1, (x) => {
      x.fillStyle = x.strokeStyle = '#ff0';
      x.lineWidth = 2;
      x.globalCompositeOperation = 'source-over';
      twig(x, S - 4, 16, 2.75, -0.75, 178, 7);
      twig(x, S - 6, 24, 2.18, -0.42, 196, 8);
      twig(x, S - 18, 6, 3.02, -0.5, 132, 5);
    });
    let at = pic.tex;
    const soft = [];
    for (const r of [1.3, 4.2]) {
      const a = gl.target(S, S, g.RGBA8),
        b = gl.target(S, S, g.RGBA8);
      for (const [to, step] of [
        [a, [r / S, 0]],
        [b, [0, r / S]],
      ]) {
        gl.into(to);
        this.blur.use({ uTex: { tex: at, unit: 0 }, uStep: step });
        gl.quad();
        at = to.tex;
      }
      soft.push(b.tex);
    }
    const all = gl.target(S, S, g.RGBA8);
    gl.into(all);
    gl.program('in vec2 vUv;out vec4 o;uniform sampler2D uA,uB;void main(){vec2 e=smoothstep(0.,.02,vUv)*smoothstep(1.,.98,vUv);o=vec4(texture(uA,vUv).r,texture(uB,vUv).r,0,1)*min(e.x+step(.9,vUv.x),1.)*e.y;}').use({ uA: { tex: soft[0], unit: 0 }, uB: { tex: soft[1], unit: 1 } });
    gl.quad();
    return all.tex;
  }
  /** Another hour. */
  hour(name, dur = 1.5) {
    const a = structuredClone(this.now),
      b = DAY[name];
    const mix = (p, q, x) => (Array.isArray(p) ? p.map((v, i) => lerp(v, q[i], x)) : lerp(p, q, x));
    tween('hour', still.matches ? 0 : dur, (x) => {
      for (const k in b) this.now[k] = mix(a[k], b[k], x);
      const l = this.now.shade.map((v) => Math.round(255 * Math.pow(v * 0.86, 1 / 2.2)));
      document.documentElement.style.setProperty('--room', `rgb(${l})`);
    }, { curve: ease.soft });
  }
  /** Puts glass number i somewhere, w and h being half its size. */
  put(i, x, y, w, h = w, now) {
    const p = this.glass[i];
    [p.x.to, p.y.to, p.w.to, p.h.to] = [x, y, w, h];
    if (now) for (const k in p) p[k].jump(p[k].to);
  }
  /** How the first piece is ground: its corners, its height, its round edge, how far that goes inwards, how much it enlarges. */
  form(r, tall, bevel, dome, mag, now) {
    const s = this.shape,
      p = this.glass[0];
    [s.r.to, p.tall.to, p.bevel.to, s.dome.to, s.mag.to] = [r, tall, bevel, dome, mag];
    if (now) for (const k of [s.r, p.tall, p.bevel, s.dome, s.mag]) k.jump(k.to);
  }
  step(t, dt) {
    for (const p of this.glass) for (const k in p) p[k].step(dt);
    for (const k in this.shape) this.shape[k].step(dt);
  }
  /** Prints a picture, or a part of it, on the page: to says how strongly it goes on the surface, under the glass in black, and in blue. */
  press(pic, x, y, w, h, to, cut = [0, 0, 1, 1], whole = 0) {
    this.stamp.use({ uAt: [x, y, w, h], uCut: cut, uRes: [this.w, this.h], uTex: { tex: pic.tex, unit: 0 }, uTo: [...to, 1], uWhole: whole });
    this.gl.g.drawArrays(this.gl.g.TRIANGLE_STRIP, 0, 4);
  }
  draw(t) {
    const { gl, now, w, h, d } = this,
      g = gl.g;
    if (gl.lost || !w) return;
    // 1. what is printed: the sheet below, then the one that slides over it
    gl.into(this.ink);
    g.enable(g.SCISSOR_TEST);
    g.enable(g.BLEND);
    g.blendFunc(g.ONE, g.ONE);
    g.blendEquation(g.MAX);
    g.clearColor(0, 0, 0, 1);
    for (const s of this.sheets) {
      const x0 = clamp(Math.max(0, s.x), 0, w),
        x1 = clamp(Math.min(w, s.x + w), 0, w);
      if (x1 <= x0) continue;
      g.scissor(Math.round(x0 * d), 0, Math.round((x1 - x0) * d), this.ink.h);
      g.clear(g.COLOR_BUFFER_BIT);
      if (s.pic) this.press(s.pic, s.x, 0, w, h, [1, 1, 1], undefined, 1);
      s.live?.(s.x);
    }
    g.disable(g.SCISSOR_TEST);
    // 2. the sun through the glass, once for each of three colours
    g.blendEquation(g.FUNC_ADD);
    const G = new Float32Array(16),
      box = [1e9, 1e9, -1e9, -1e9];
    this.glass.forEach((p, i) => {
      const a = [p.x.v, p.y.v, Math.max(0, p.w.v), Math.max(0, p.h.v)];
      G.set(a, i * 4);
      if (a[2] < 1) return;
      box[0] = Math.min(box[0], a[0] - a[2] - 6);
      box[1] = Math.min(box[1], a[1] - a[3] - 6);
      box[2] = Math.max(box[2], a[0] + a[2] + 6);
      box[3] = Math.max(box[3], a[1] + a[3] + 6);
    });
    const s = this.shape,
      a = now.win[4],
      common = {
        uRes: [w, h],
        uT: still.matches ? 0 : t,
        uG: { list: 4, data: G },
        uCut: { list: 2, data: new Float32Array(this.glass.flatMap((p) => [Math.max(1, p.tall.v), Math.max(3, p.bevel.v)])) },
        uGp: [Math.max(1, s.r.v), clamp(s.dome.v, 0, 1)],
        uSun: now.dir,
        uLift: 44,
        uSoft: now.soft,
        uWin: [now.win[0], now.win[1], now.win[2], now.win[3]],
        uTurn: [Math.cos(a), Math.sin(a)],
        uTree: { tex: this.tree, unit: 2 },
      };
    gl.into(this.caustic);
    g.clear(g.COLOR_BUFFER_BIT);
    if (box[2] > box[0]) {
      g.blendFunc(g.ONE, g.ONE);
      g.bindVertexArray(this.net);
      this.bent.use({ ...common, uBox: box });
      [
        [[1, 0, 0], 1.478],
        [[0, 1, 0], 1.52],
        [[0, 0, 1], 1.566],
      ].forEach(([m, ior]) => {
        this.bent.use({ uMask: m, uIor: ior });
        g.drawElements(g.TRIANGLES, this.count, g.UNSIGNED_INT, 0);
      });
      g.bindVertexArray(null);
    }
    g.disable(g.BLEND);
    gl.into(this.caustic2);
    this.blur.use({ uTex: { tex: this.caustic.tex, unit: 0 }, uStep: [1.1 / w, 0] });
    gl.quad();
    gl.into(this.caustic);
    this.blur.use({ uTex: { tex: this.caustic2.tex, unit: 0 }, uStep: [0, 1.1 / h] });
    gl.quad();
    // 3. the page
    gl.into(null);
    this.page.use({
      ...common,
      uPx: d,
      uMag: s.mag.v,
      uPress: this.cut < 1e3 ? 0.62 : 0.2,
      uShade: now.shade,
      uSunC: now.lit.map((v, i) => Math.max(0, v - now.shade[i])),
      uBlue: this.blue,
      uBlack: this.black,
      uSlip: this.slip,
      uCutY: [this.cut, 0],
      uRays: this.rays,
      uBands: this.bands,
      uInk: { tex: this.ink.tex, unit: 0 },
      uBent: { tex: this.caustic.tex, unit: 1 },
    });
    gl.quad();
  }
}
