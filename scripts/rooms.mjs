// The rooms behind the screens: a painted wall, a table or a floor, with the sun coming through a window. Each one is worked
// out here once and kept as a small picture, so the app needs no 3D graphics for it and looks the same on every phone.
//
//   node scripts/rooms.mjs [name …]      all of them, or only these
//
// Writes src/rooms/titanium.webp (the brushing of the metal parts), src/rooms/<name>.webp and src/rooms.css, which gives every room its picture and the colours that go with it:
//   --wall  the colour of the picture as a whole, there before the picture is, and for a phone that shows none
//   --deep  the same paint in the dark: the bar at the bottom, what lies over the page
//   --pane  clear glass in front of it: the wall, a little lighter
//   --lit   the light it throws back, as three numbers for rgba(): the rim and the glow of glass
//   --top   the colour along the upper edge, for the phone's own bar over the website
// and, as a note for tests/rooms.test.ts, the size of the picture and its darkest and its lightest spot.
//
// Playwright is the one installed on the machine (NODE_PATH=$(npm root -g) if it is not found).
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';

const { chromium } = createRequire(import.meta.url)('playwright');
/** The size of a phone, in the pixels of the page. A shorter one shows less of the lower end. */
const W = 412,
  H = 915;
/**
 * No spot of a room is lighter than this (0 is black, 1 is white). A page scrolls, so words come by every spot of it, and
 * white ones need 4.5 to 1 there, the quieter ones too (tests/rooms.test.ts).
 */
const TOP = 0.145;

const hex = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);
const times = (a, m) => a.map((v) => v * m);
/**
 * What a room is made of. at: where its middle stands on the page and how many pixels a decimetre has there. pitch, away: how
 * steeply and from how far one looks. sun: degrees to the right, degrees up; 0 is behind the eye. win: half the width and
 * height of the window, its bars, how soft the edges get. aim: the spot the middle of the window's light falls on.
 */
const look = ({ wall, beam = '#fff0d8', sky = '#cfd8ff', much = 3.4, air = 0.62, at, pitch, away, sun, aim, win, cove, far, thrown = 1, top = TOP }) => ({ wall: hex(wall), beam: times(hex(beam), much), sky: times(hex(sky), air), at, pitch, away, sun, aim, win, cove, set: [far, thrown], top, paint: wall });
const wall = (paint, x, y, size, more = {}) => {
  const f = 27 / size,
    { aim = [0.5, 0, 10], win = [6, 8.6, 0.3], ...rest } = more;
  return look({ wall: paint, at: [x, y, size], pitch: 7, away: 110, sun: [-30, 24], aim: times(aim, f), win: [...times(win, f), 0.013], cove: [9.5, 5], far: 30, ...rest });
};
const table = (paint, y = 390, more = {}) => look({ wall: paint, at: [206, y, 63.86], pitch: 45, away: 80, sun: [-130, 36], aim: [0.2, -0.2, 0], win: [2.7, 3.9, 0.1, 0.006], cove: [22, 6], far: 20, ...more });
const floor = (paint, more = {}) => look({ wall: paint, at: [206, 366.6, 36.256], pitch: 60, away: 60, sun: [-118, 34], aim: [0, 0, 0], win: [3.9, 5.6, 0.16, 0.008], cove: [30, 6], far: 24, ...more });

const ROOMS = {
  // Today, by the clock of the phone
  morning: table('#157079', 390, { sun: [-112, 24], aim: [-0.2, -0.6, 0], win: [2.4, 4.4, 0.1, 0.006], beam: '#ffe9c4' }),
  day: table('#1B6285', 390, { sun: [-150, 46], win: [2.6, 3.9, 0.1, 0.006], beam: '#fff4e2' }),
  evening: table('#6a4a8c', 390, { sun: [112, 20], aim: [0.2, -0.6, 0], win: [2.3, 4.2, 0.1, 0.006], beam: '#ffc78e', much: 3 }),
  night: table('#3b3a78', 390, { sun: [-140, 40], beam: '#b9c8ff', much: 1.7, air: 0.6 }),
  // Meals, by the meal that is chosen
  breakfast: table('#157079', 390, { sun: [-114, 24], beam: '#ffe9c4', aim: [0, 0.4, 0] }),
  lunch: table('#1B6285', 390, { sun: [-150, 48], beam: '#fff4e2', aim: [0, 0.4, 0] }),
  snack: table('#815B26', 390, { sun: [-128, 34], aim: [0, 0.4, 0] }),
  dinner: table('#803A5B', 390, { sun: [118, 24], beam: '#ffcf9c', aim: [0, 0.4, 0] }),
  // everything that logs or changes a food
  food: table('#376B43', 234, { aim: [0.2, -0.5, 0], win: [2.7, 3.4, 0.1, 0.006] }),
  // training
  train: wall('#803A5B', 206, 350, 15.38, { sun: [-34, 22], aim: [0.4, 0, 9.4], win: [6.6, 8.6, 0.3] }),
  gym: wall('#803A5B', 206, 465, 18.9, { sun: [-30, 18], aim: [0.8, 0, 9.4], win: [6.6, 9, 0.3] }),
  rest: wall('#1B6285', 288, 597, 17.2, { sun: [30, 20], aim: [-2, 0, 9], win: [7, 9, 0.3] }),
  done: wall('#534891', 288, 624, 18.4, { sun: [-26, 16], aim: [1, 0, 11], win: [5, 8, 0.3] }),
  // Progress, by its part
  weight: wall('#534891', 206, 796, 27, { sun: [-30, 26], aim: [0.6, 0, 13], win: [6.2, 8.4, 0.3] }),
  plate: wall('#157079', 206, 796, 27, { sun: [-12, 34], aim: [0, 0, 13], win: [6.2, 8.4, 0.3] }),
  strength: wall('#803A5B', 206, 796, 27, { sun: [28, 26], aim: [-0.6, 0, 13], win: [6.2, 8.4, 0.3] }),
  // weight, water and steps, and Settings
  scale: floor('#157079', { aim: [0.2, 0.4, 0] }),
  quiet: wall('#3B3A78', 206, 796, 27, { sun: [24, 30], aim: [0.4, 0, 14], win: [6.6, 8, 0.3], much: 2.6 }),
  // the welcome
  orange: table('#B64C1B', 351, { aim: [0.3, 0.1, 0], win: [2.5, 2.9, 0.1, 0.006] }),
  sex: wall('#803A5B', 206, 597, 19.53, { sun: [-30, 20], aim: [0, 0, 9], win: [6.4, 8, 0.3] }),
  age: wall('#534891', 206, 796, 27, { sun: [-30, 24], aim: [0.4, 0, 16.4], win: [6, 6.4, 0.3] }),
  height: wall('#1B6285', 301, 574, 17.6, { sun: [34, 22], aim: [-1.6, 0, 10], win: [6, 9, 0.3] }),
  goal: floor('#376B43', { sun: [-138, 44], aim: [0.4, 0, 0] }),
  week: wall('#815B26', 323, 340, 16.1, { sun: [-34, 22], aim: [-1, 0, 9], win: [6.4, 8.4, 0.3] }),
  diet: table('#B64C1B', 452),
  // the one light room: the daily target, with dark words
  target: table('#E9DFCB', 328, { aim: [0.4, -0.1, 0], win: [2.6, 3.7, 0.1, 0.006], beam: '#ffe9c6', sky: '#fff8f0', much: 2.3, air: 0.62, thrown: 0.3, top: 0.95 }),
};

const VERTEX = `#version 300 es
out vec2 vUv;void main(){vUv=vec2(gl_VertexID&1,gl_VertexID>>1)*2.;gl_Position=vec4(vUv*2.-1.,0.,1.);}`;
const FRAGMENT = `#version 300 es
precision highp float;in vec2 vUv;out vec4 o;
uniform vec2 uRes,uPitch,uCove,uSet;uniform vec4 uAt,uWin;uniform vec3 uSun,uBeam,uSky,uWall,uAim;uniform float uTop;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float edge(float x,float s){return smoothstep(-s,s,x);}
/* how much of the sun comes through the window to a place; wide is how soft its edge is */
float window(vec3 p,vec3 c,vec3 n,vec3 h,float wide){
  float t=dot(c-p,n)/dot(uSun,n);vec3 q=p+uSun*t-c;float s=wide+max(t,0.)*uWin.w,a=dot(q,h),b=q.z;
  float v=edge(uWin.x-abs(a),s)*edge(uWin.y-abs(b),s),bar=uWin.z;
  v*=1.-(1.-edge(abs(a)-bar,s*.8))*min(1.,bar/s*1.6);v*=1.-(1.-edge(abs(b-uWin.y*.18)-bar,s*.8))*min(1.,bar/s*1.6);
  return v;
}
void main(){
  vec2 px=vec2(vUv.x,1.-vUv.y)*uRes,s=vec2(px.x-uAt.x,uAt.y-px.y)/uAt.z;
  vec3 up=vec3(0.,uPitch.x,uPitch.y),to=vec3(0.,-uPitch.y,uPitch.x),eye=to*uAt.w,d=normalize(vec3(s.x,0.,0.)+up*s.y-eye);
  /* the wall runs into the floor in one soft bend */
  float D=uCove.x,R=uCove.y;vec3 p,n;
  float tf=d.z<-1e-4?-eye.z/d.z:1e5,tw=(D-eye.y)/max(d.y,1e-4);p=eye+d*tf;n=vec3(0,0,1);bool wall=false;
  if(tf>9e4||p.y>D-R){
    vec3 q=eye+d*tw;
    if(q.z>R){p=q;n=vec3(0,-1,0);wall=true;}
    else{vec2 a=vec2(D-R,R),e=eye.yz-a,f=d.yz;float A=dot(f,f),B=dot(e,f),C=dot(e,e)-R*R,h=max(B*B-A*C,0.);p=eye+d*((-B+sqrt(h))/A);n=vec3(0.,-(p.yz-a)/R);}
  }
  /* hand painted plaster: the colour stands a little thicker here and there */
  vec3 paint=uWall;vec2 g=wall?p.xz:vec2(p.x,p.y+p.z*2.);
  float brush=vn(g*vec2(.16,.22)+3.)*.55+vn(g*vec2(.42,.6)+17.)*.3+vn(g*vec2(1.3,1.7)+41.)*.15;
  paint*=1.+(brush-.5)*.17;
  vec3 wn=normalize(vec3(uSun.xy*mat2(.91,.42,-.42,.91),0.)),wh=vec3(-wn.y,wn.x,0.),c=uAim+uSun*uSet.x;
  float seen=window(p,c,wn,wh,.10);
  /* the light of the sky through the window, and what the bright patch throws back into the room */
  vec3 w=c-p;float far=length(w),face=max(dot(n,w/far),0.);
  vec3 sky=uSky*(.40+2.1*face/(1.+far*far*.0016)),a=p-uAim;float near=1./(1.+dot(a,a)*.010);
  vec3 most=paint/max(max(paint.r,paint.g),max(paint.b,.02)),thrown=uBeam*paint*(.30*near+.055)*uSet.y;
  vec3 col=paint*(uBeam*max(dot(n,uSun),0.)*seen+sky*mix(vec3(1.),most,.45)+thrown*1.5);
  /* whatever is too bright for words is taken down softly */
  float l=dot(col,vec3(.2126,.7152,.0722)),k=uTop*.62;
  col*=l>k?(k+uTop*.38*(1.-exp(-(l-k)/(uTop*.38))))/l:1.;
  col=col/(1.+col*.16)*1.02;
  o=vec4(pow(max(col,0.),vec3(1./2.2))+(h21(gl_FragCoord.xy)-.5)*.004,1.);
}`;

/** Runs in the browser: draws one room, and says how light and dark it is. */
function draw([look, W, H, vertex, fragment]) {
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H }),
    g = c.getContext('webgl2', { preserveDrawingBuffer: true, alpha: false }),
    prog = g.createProgram();
  for (const [type, text] of [[g.VERTEX_SHADER, vertex], [g.FRAGMENT_SHADER, fragment]]) {
    const s = g.createShader(type);
    g.shaderSource(s, text);
    g.compileShader(s);
    if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s));
    g.attachShader(prog, s);
  }
  g.linkProgram(prog);
  g.useProgram(prog);
  const R = Math.PI / 180,
    [az, el] = look.sun.map((v) => v * R),
    put = (name, v) => g[`uniform${v.length}f`](g.getUniformLocation(prog, name), ...v);
  put('uRes', [W, H]);
  put('uPitch', [Math.sin(look.pitch * R), Math.cos(look.pitch * R)]);
  put('uAt', [...look.at, look.away]);
  put('uSun', [Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), Math.sin(el)]);
  for (const [k, v] of [['uBeam', look.beam], ['uSky', look.sky], ['uWall', look.wall], ['uAim', look.aim], ['uWin', look.win], ['uCove', look.cove], ['uSet', look.set], ['uTop', [look.top]]]) put(k, v);
  g.drawArrays(g.TRIANGLES, 0, 3);
  const two = Object.assign(document.createElement('canvas'), { width: W, height: H }),
    pen = two.getContext('2d', { willReadFrequently: true });
  pen.drawImage(c, 0, 0);
  const url = two.toDataURL('image/webp', 0.86);
  // measured in the picture the app gets, not in the one that was drawn
  return new Promise((done, fail) => {
    const img = new Image();
    img.onerror = fail;
    img.onload = () => {
      pen.drawImage(img, 0, 0);
      const px = pen.getImageData(0, 0, W, H).data,
        sum = [0, 0, 0],
        head = [0, 0, 0];
      let light = 0,
        lit = [0, 0, 0],
        dark = 1,
        dim = [0, 0, 0];
      const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      for (let i = 0; i < px.length; i += 4) {
        const rgb = [px[i], px[i + 1], px[i + 2]],
          l = 0.2126 * lin(rgb[0] / 255) + 0.7152 * lin(rgb[1] / 255) + 0.0722 * lin(rgb[2] / 255);
        if (l > light) [light, lit] = [l, rgb];
        if (l < dark) [dark, dim] = [l, rgb];
        rgb.forEach((v, k) => {
          sum[k] += v;
          if (i < W * 4 * 40) head[k] += v;
        });
      }
      done({ url, light, dark, lit, dim, wall: sum.map((v) => v / (W * H)), top: head.map((v) => v / (W * 40)) });
    };
    img.src = url;
  });
}

const rgb = (v) => '#' + v.map((x) => Math.round(Math.min(255, Math.max(0, x))).toString(16).padStart(2, '0')).join('').toUpperCase();
/** Runs in the browser: the fine lines that a brush leaves in titanium, light and dark, over nothing. */
function brushed([w, h]) {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h }),
    x = c.getContext('2d');
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647), seed / 2147483647);
  for (let i = 0; i < 1500; i++) {
    const long = 60 + rnd() * 380,
      at = rnd() * 680 - 200;
    x.fillStyle = rnd() < 0.5 ? `rgba(255,255,255,${(rnd() * 0.1).toFixed(3)})` : `rgba(40,36,30,${(rnd() * 0.06).toFixed(3)})`;
    x.fillRect(at, Math.floor(rnd() * 128), long, 1);
  }
  return c.toDataURL('image/webp', 0.9);
}
/** Glass for white words is held to the same limit as the picture: over an orange wall it would come out too light for them. */
const pane = (v) => {
  const lin = v.map((x) => (x / 255 <= 0.04045 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4)),
    k = Math.min(1, TOP / (0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]));
  return k === 1 ? v : lin.map((x) => 255 * (1.055 * (x * k) ** (1 / 2.4) - 0.055));
};
const channels = (linear) => linear.map((v) => Math.round(255 * v ** (1 / 2.2))).join(',');
const paintAt = (linear) => rgb(linear.map((v) => 255 * v ** (1 / 2.2)));
const only = process.argv.slice(2),
  browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }),
  page = await browser.newPage(),
  lines = [];
mkdirSync('src/rooms', { recursive: true });
let bytes = 0;
if (!only.length || only.includes('titanium')) writeFileSync('src/rooms/titanium.webp', Buffer.from((await page.evaluate(brushed, [240, 72])).split(',')[1], 'base64'));
for (const [name, r] of Object.entries(ROOMS)) {
  const m = await page.evaluate(draw, [r, W, H, VERTEX, FRAGMENT]),
    file = Buffer.from(m.url.split(',')[1], 'base64'),
    most = Math.max(...r.wall),
    warm = hex('#fff0d8');
  if (!only.length || only.includes(name)) writeFileSync(`src/rooms/${name}.webp`, file);
  bytes += file.length;
  const lit = r.wall.map((c, i) => (c / most) * 0.72 + 0.28).map((c, i) => c * (0.4 + 0.6 * warm[i])),
    deep = times(r.wall, name === 'target' ? 0.62 : 0.16);
  lines.push(`[data-room=${name}]{--room:url(./rooms/${name}.webp);--wall:${rgb(m.wall)};--deep:${paintAt(deep)};--pane:${rgb(name === 'target' ? m.wall.map((v) => v + (255 - v) * 0.5) : pane(m.wall.map((v) => v * 1.1 + (255 - v) * 0.045)))};--lit:${channels(lit)};--top:${rgb(m.top)}} /* ${file.length} bytes, ${rgb(m.dim)} to ${rgb(m.lit)} */`);
  console.log(`${name.padEnd(10)} ${(file.length / 1024).toFixed(1).padStart(5)} KB  lightest ${m.light.toFixed(3)} ${rgb(m.lit)}  darkest ${m.dark.toFixed(3)}  wall ${rgb(m.wall)}`);
}
await browser.close();
writeFileSync('src/rooms.css', `/* Made by scripts/rooms.mjs: change a room there, not here. */\n${lines.join('\n')}\n`);
console.log(`${lines.length} rooms, ${Math.round(bytes / 1024)} KB`);
