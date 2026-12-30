'use strict';
/* global $, $$, clamp, lerp, smooth, fmt, still, Clock, everyFrame, onDraw, startClock, ease, tween, after, Spring, buzz, Scrub, me, ACTIVITY, DIETS, healthyKg, target, feet, kilo, rgb, Sharpness, make, drag, show, undoLine, Scenes, Loom, Cloth, band, Strings, STRING, usual, count, read, like, MEALS, day, portion, fromDish, plan, left, eaten, proteinLeft, add, change, remove, putBack, nextMeal, dishesFor, twoLines, DAYS, past, dateOf, sayDate, now, lostSoFar, arrival, one, gym, startWorkout, move, setDone, clock, pretend, lookOf, MOTIFS */
// Silk: a day is a length of cloth. What one eats is woven in, the loose threads are what is left. Going somewhere
// lets another silk down over this one, and whatever can be pressed next is always on the gold border at the foot.

const stage = $('#stage'),
  nav = $('#nav'),
  plus = $('#plus'),
  back = $('#back'),
  undo = $('#undo'),
  goButton = $('#go'),
  begin = $('#begin'),
  controls = $('#one');
let W = 390,
  H = 844;
const loom = new Loom($('#loom'));
stage.classList.toggle('flat', !loom.ok);

const SILK = {
  sunset: { A: '#FF9A5A', B: '#D92F6E', dir: 0.3, dark: '#5A0E2E', light: true },
  peacock: { A: '#3FC1B0', B: '#2F50C8', C: '#FFF0C4', D: '#E3B85A', dir: -0.42, dark: '#0F1B4D', leaf: '#FFF6DC', light: true },
  champagne: { A: '#FFEBDA', B: '#F0AEB2', C: '#F2BE55', D: '#C98A25', S: '#FFD3B0', S2: '#F07F9C', dir: 0.5, dark: '#7E1040' },
  lilac: { A: '#CFE0FF', B: '#EFAEDB', C: '#F2C75C', D: '#C0902C', S: '#B9CCFA', S2: '#EE93CB', dir: -0.25, dark: '#45197A' },
  marigold: { A: '#FFDB7A', B: '#F0913E', dir: 0.42, dark: '#5C1A12' },
  plum: { A: '#D66BB0', B: '#5B2F9C', dir: -0.3, dark: '#2A0E4E', light: true },
};
const cloth = (name, opt) => new Cloth(loom, { ...SILK[name], ...opt });
/** The silk of a food. */
const DYE = {
  roti: ['#F4C67E', '#DB8E3F'], paratha: ['#EDBB74', '#C97C36'], dal: ['#FFD25A', '#F0952C'], sambar: ['#F98B4B', '#C8402A'], chai: ['#C98A62', '#84442B'],
  rice: ['#FFF6EA', '#E3C9BD'], curd: ['#EFF4FF', '#B4C6EE'], idli: ['#F8EFF2', '#D2BBD6'], milk: ['#F4F6FF', '#C2CDEE'], lassi: ['#FFF0DC', '#F0C6B0'], chaas: ['#F3F7E4', '#BFD8B8'], shake: ['#C7A79A', '#8A5550'],
  egg: ['#FFE79A', '#F6B63C'], omelette: ['#FFE07A', '#EDA22E'], chilla: ['#FFDD73', '#E59A2A'], poha: ['#FFE066', '#E9A91E'], khichdi: ['#F8DA7E', '#D79C34'], sheets: ['#FFE56E', '#DDB22A'], crumbs: ['#FBE3A0', '#DDA246'], dosa: ['#F3B469', '#C46E2C'],
  banana: ['#FFE45C', '#EFB51C'], mango: ['#FFC23E', '#F2801C'], orange: ['#FFA74A', '#EC611C'], papaya: ['#FFA868', '#E8603C'], apple: ['#F0607A', '#B0183E'], berry: ['#E8487A', '#8E1450'], grapes: ['#A56CC4', '#4C2C84'], pear: ['#DCE383', '#97B044'], melon: ['#FF8E94', '#D8405E'],
  paneer: ['#FFDDB6', '#F29C6C'], chicken: ['#F7A08C', '#C8466A'], fish: ['#6CC5D6', '#2C68AE'], cubes: ['#F2834A', '#AE3A2C'], biryani: ['#F0AE58', '#B8562A'], rajma: ['#C8566E', '#7C1C42'], chole: ['#E3AC62', '#A8622E'], aloo: ['#F6D566', '#CF9426'],
  green: ['#8ECF78', '#2C8E70'], almonds: ['#D3986A', '#8C4E32'], peanuts: ['#E6BE88', '#B3793F'], bread: ['#F0CA94', '#C48B4A'],
};
const bright = (hexes) => hexes.map(rgb).reduce((a, c) => a + (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / hexes.length, 0);
/** Dark letters on a light silk, light ones on a dark silk. */
const ink = (hexes) => (bright(hexes) > 0.27 ? 1 : 0);

/* ---------- the gold border ----------
 * It holds what can be pressed. A second one stands above it where a section starts something. */
const TOOTH = 15; // the teeth on its upper side
const border = { on: new Spring(0, 1.5, 0.86), sink: new Spring(0, 3.4, 0.6), high: 84 },
  ribbon = { on: new Spring(0, 1.6, 0.82), sink: new Spring(0, 3.4, 0.6), high: 76 },
  knob = { r: new Spring(0, 1.9, 0.6), sink: new Spring(0, 3.4, 0.5) };
const borderTop = () => H - border.high; // where it is when it is there
const over = (n) => H - border.high * n - (1 - n) * -40;
const ribbonAt = (n) => borderTop() - 40 - ribbon.high + (1 - n) * 40;
for (const [el, b] of [
  [goButton, border],
  [begin, ribbon],
  [plus, knob],
  ...$$('button', controls).map((x) => [x, border]),
]) {
  el.addEventListener('pointerdown', () => (b.sink.to = 1));
  for (const k of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(k, () => (b.sink.to = 0));
}

/* ---------- from one silk to the next ---------- */
const fall = { u: 1, old: 0, way: 'top' };
const shift = () => {
  const k = 1 - fall.u;
  return fall.way === 'top' ? [0, -(H + 76) * k] : [(fall.way === 'left' ? -1 : 1) * (W + 66) * k, 0];
};
const MAIN = ['today', 'meals', 'train', 'progress'];
const strings = new Strings();
const touch = { x: new Spring(0, 5, 0.9), y: new Spring(0, 5, 0.9), s: new Spring(0, 1.7, 0.5) };
const ground = [rgb('#FDF5EB'), rgb('#F1DCCB')];
/** Everything of the screen that is on, without the border. */
function picture() {
  const s = scenes.now;
  if (!s || !loom.ok) return;
  loom.back(...ground, fall.old);
  const at = shift();
  if (s.under) s.draw(at);
  for (const c of s.cloths) loom.put(c, at, c.held ? strings : null);
  if (!s.under) s.draw?.(at);
}
function walk(was, name, opt, enter) {
  const to = all[name],
    same = was && all[was].cloths.some((c) => to.cloths.includes(c));
  if (was && loom.ok && !same) {
    loom.keep(picture);
    fall.old = 1;
  }
  for (const w of $$('[data-step],.ask')) w.style.transform = '';
  enter();
  for (const c of to.cloths) {
    c.touch = touch;
    c.p.hidden = false;
  }
  for (const c of loom.all) if (!to.cloths.includes(c)) c.p.hidden = true;
  chrome();
  stage.classList.toggle('light', !!to.cloths[0]?.light && !to.open);
  if (!was || same || still.matches) {
    fall.u = 1;
    fall.old = 0;
    return void tidy();
  }
  fall.way = opt.swipe ? (opt.swipe > 0 ? 'right' : 'left') : 'top';
  fall.u = 0;
  for (const c of to.cloths) {
    const g = c.gain.to;
    c.gain.jump(g + (to.open ? 0.25 : 0.65));
    c.gain.to = g;
  }
  tween('fall', opt.swipe ? 0.7 : 0.95, (x) => {
    fall.u = x;
    fall.old = to.open ? 1 - smooth(0.25, 0.92, x) : 1;
  }, {
    curve: (x) => 1 - Math.pow(1 - x, 3),
    end: () => {
      fall.old = 0;
      tidy();
    },
  });
}
/** What is not on the screen gives its letters back. */
function tidy() {
  for (const c of loom.all) if (!scenes.now?.cloths.includes(c)) c.mask.free();
}
/** What stands on the border follows from the screen and what it is doing. */
function chrome() {
  const s = scenes.now,
    main = MAIN.includes(scenes.live),
    label = s.go?.() || '',
    start = s.start?.() || '',
    mode = s.held ? 'one' : label ? 'go' : main ? 'nav' : '';
  border.on.to = mode ? 1 : 0;
  show(nav, mode === 'nav', { y: 0, dur: 0.3 });
  show(controls, mode === 'one', { y: 0, dur: 0.3 });
  show(goButton, mode === 'go', { y: 0, dur: 0.3 });
  if (label && goButton._label !== label) goButton.innerHTML = goButton._label = label;
  knob.r.to = mode === 'nav' ? 33 : 0;
  plus.hidden = mode !== 'nav';
  ribbon.on.to = start ? 1 : 0;
  show(begin, !!start, { y: 0, dur: 0.3 });
  if (start) begin.textContent = start;
  show(back, !!s.back && !(typeof s.back === 'object'), { y: 0, dur: 0.3 });
  show($('#line'), !!s.line, { y: 0, dur: 0.3 });
  stitch();
}
const stitches = { x: new Spring(0, 1.7, 0.8), w: new Spring(40, 1.7, 0.9) };
function stitch(quick) {
  const b = $(`#nav [data-go="${scenes.name}"]`);
  if (!b || nav.hidden) return;
  const r = document.createRange();
  r.selectNodeContents(b);
  const a = r.getBoundingClientRect(),
    n = nav.getBoundingClientRect(),
    k = n.width / nav.offsetWidth || 1;
  stitches.x.to = (a.left - n.left) / k;
  stitches.w.to = a.width / k;
  if (quick || !stitches.placed) for (const s of [stitches.x, stitches.w]) s.jump(s.to);
  stitches.placed = true;
}
const lay = (el, l, t, w, h) => (el.style.cssText += `;transform:translate(${Math.round(l)}px,${Math.round(t)}px);width:${Math.round(w)}px;height:${Math.round(h)}px`);

/* ---------- the opening: the loom weaves the name ---------- */
const all = {};
const TITLE = 24; // room at the sides
const first = cloth('sunset', { gain: 0.3, held: 1, pat: 1 }),
  fell = { v: 0 };
first.edge = (x) => fell.v + 1.2 * Math.sin(x * 0.13) + 0.8 * Math.sin(x * 0.41);
const nameItems = () => {
    const s = Math.min(W * 0.46, H * 0.212),
      y = H * 0.115 + s * 0.7;
    return [
      { t: 'Cals', x: TITLE - 2, y, size: s, max: W - 2 * TITLE },
      { t: 'and', x: TITLE + 2, y: y + s * 0.47, size: s * 0.42 },
      { t: 'Reps', x: TITLE - 2, y: y + s * 1.16, size: s, max: W - 2 * TITLE },
    ];
  },
  row = (names, y, size) => names.map((icon, i) => ({ icon, x: TITLE + size / 2 + (i * (W - 2 * TITLE - size)) / (names.length - 1), y, size }));
all.launch = {
  cloths: [first],
  open: true,
  enter() {
    const big = W * 0.135;
    first.set([...nameItems(), ...row(['roti', 'dal', 'mango', 'egg', 'chai'], borderTop() - TOOTH - big * 0.95, big)], { quick: true });
    first.gain.jump(0.3);
    first.loose.jump(0);
    fell.v = 0;
    border.on.jump(0);
    if (still.matches) {
      fell.v = H + 60;
      first.gain.jump(0.9);
      return void after('go', 0.3, () => scenes.name === 'launch' && scenes.go('welcome'));
    }
    tween('threads', 0.9, (x) => first.loose.jump(x * (H + 70)), { delay: 0.1 });
    tween('weave', 2.05, (x) => {
      const p = x * 9,
        k = p % 1,
        way = Math.floor(p) % 2 ? -1 : 1;
      if (Math.floor(p) !== this.pass) buzz(5);
      this.pass = Math.floor(p);
      fell.v = x * (H + 60);
      first.shuttle = [lerp(-70, W + 70, way > 0 ? k : 1 - k), fell.v + 10, way, x < 1 ? 1 : 0];
    }, {
      delay: 0.8,
      curve: (x) => (x < 0.5 ? 1.7 * x * x : 0.425 + (x - 0.5) * 1.15),
      end: () => {
        first.loose.jump(0);
        // the loom lets go of the cloth
        first.gain.to = 0.95;
        first.gain.vel = 6;
        buzz(14);
        after('go', 0.55, () => scenes.name === 'launch' && scenes.go('welcome'));
      },
    });
  },
  leave() {
    stop('weave');
    stop('threads');
  },
  tap: () => scenes.go('welcome'),
};
all.welcome = {
  cloths: [first],
  go: () => `${GOOGLE}Continue with Google`,
  enter() {
    fell.v = H + 60;
    first.loose.jump(0);
    first.shuttle[3] = 0;
    first.gain.to = 0.95;
    this.size();
  },
  size(quick) {
    const n = nameItems(),
      big = W * 0.135,
      s = W * 0.059,
      y = n[2].y + Math.max(H * 0.068, n[2].size * 0.25 + s);
    first.set([...n, { t: 'What you eat is woven in.', x: TITLE, y, size: s, fine: true, max: W - 2 * TITLE }, { t: 'The loose threads are what’s left.', x: TITLE, y: y + s * 1.3, size: s, fine: true, max: W - 2 * TITLE }, ...row(['roti', 'dal', 'mango', 'egg', 'chai'], borderTop() - TOOTH - big * 0.95, big)], { quick });
  },
};
const GOOGLE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.5 5.5 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.8z" /><path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z" /><path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1z" /><path fill="#EA4335" d="M12 4.7c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-5 6.7-5z" /></svg>';

/* ---------- two silks side by side ---------- */
{
  const silks = { m: cloth('peacock', { pat: 3 }), f: cloth('sunset', { pat: 1 }) },
    STRIP = 62;
  const age = new Scrub($('#age'), { min: 18, max: 80, step: 1, value: me.age, px: 11, axis: 'x', label: 'Age', text: (v) => `${v} years old`, onInput: (v) => {
    me.age = v;
    if (all.you.ready) words(true);
  } });
  const words = (quick) => {
    const s = me.sex,
      y = H * 0.27,
      both = [{ t: 'You', x: W / 2 - 20, y, size: W * 0.165, align: 'right' }, { t: 'are', x: W / 2 + 20, y, size: W * 0.165 }];
    if (!s) {
      silks.m.set([both[0], { t: 'Male', x: W / 4, y: H * 0.56, size: W * 0.125, align: 'center', max: W / 2 - 30 }], { quick });
      silks.f.set([both[1], { t: 'Female', x: W * 0.75, y: H * 0.56, size: W * 0.125, align: 'center', max: W / 2 - 30 }], { quick });
      return;
    }
    const mid = s === 'm' ? (W - STRIP) / 2 : (W + STRIP) / 2,
      big = Math.min(W * 0.52, H * 0.25),
      other = s === 'm' ? 'f' : 'm';
    silks[s].set([
      { t: s === 'm' ? 'Male' : 'Female', x: mid, y, size: W * 0.14, align: 'center' },
      { t: String(me.age), x: mid, y: y + big * 0.86, size: big, align: 'center' },
      { arrow: '<', x: mid - W * 0.345, y: y + big * 0.52, size: 26 },
      { arrow: '>', x: mid + W * 0.345, y: y + big * 0.52, size: 26 },
      { t: 'years old', x: mid, y: y + big * 0.86 + W * 0.13, size: W * 0.09, align: 'center', fine: true },
    ], { quick });
    silks[other].set([{ t: s === 'm' ? 'Female' : 'Male', x: s === 'm' ? W - STRIP / 2 + 3 : STRIP / 2 - 3, y: H * 0.45, size: 34, turn: -Math.PI / 2, fine: true }], { quick });
  };
  const hits = () => {
    const s = me.sex,
      [m, f] = ['m', 'f'].map((k) => $(`[data-sex="${k}"]`));
    m.hidden = s === 'm';
    f.hidden = s === 'f';
    lay(m, 0, s ? 90 : 0, s ? STRIP : W / 2, borderTop() - (s ? 90 : 0));
    lay(f, s ? W - STRIP : W / 2, s ? 90 : 0, s ? STRIP : W / 2, borderTop() - (s ? 90 : 0));
    $('#age').hidden = !s;
    lay($('#age'), s === 'm' ? 0 : STRIP, 90, W - STRIP, borderTop() - 110);
  };
  const sides = (quick) => {
    const s = me.sex,
      { m, f } = silks,
      put = (k, v) => (quick ? k.jump(v) : (k.to = v));
    all.you.cloths = s === 'm' ? [f, m] : s === 'f' ? [m, f] : [f, m];
    put(m.right, s === 'm' ? W - STRIP : s === 'f' ? W : W / 2);
    put(f.left, s === 'f' ? STRIP : s === 'm' ? 0 : W / 2 - 8);
    if (!s) return;
    put(m.left, -30);
  };
  const pick = (s) => {
    me.sex = s;
    all.you.ready = true;
    silks[s].gain.vel += 6;
    sides();
    words();
    hits();
    chrome();
  };
  all.you = {
    cloths: [silks.f, silks.m],
    back: true,
    go: () => (me.sex ? 'Continue' : ''),
    enter() {
      this.ready = !!me.sex;
      sides(true);
      words(true);
      hits();
    },
    size() {
      this.enter();
    },
    tick: (dt) => age.tick(dt),
  };
  $$('[data-sex]').forEach((b) => (b.onclick = () => (buzz(8), pick(b.dataset.sex))));
}

/* ---------- a cloth as long as one is tall and as wide as one is heavy ---------- */
{
  const c = cloth('marigold', { gain: 0.75, pat: 2 }),
    long = (cm) => lerp(H * 0.6, H * 0.845, (cm - 130) / 80),
    wide = (v) => lerp(W * 0.56, W * 0.93, (v - 35) / 125),
    len = new Spring(300, 1.5, 0.6),
    sayFeet = (v) => ((f) => `${f[0]} ft ${f[1]} in`)(feet(v));
  c.edge = (x, u) => len.v + 7 * Math.sin(u * Math.PI);
  const words = (quick) => {
    const x = W / 2,
      s = Math.min(W * 0.27, H * 0.135),
      a = H * 0.245,
      b = H * 0.475;
    c.set([
      { t: String(me.heightCm), x, y: a, size: s, align: 'center', tone: 1 },
      { t: 'cm', x, y: a + 32, size: 27, align: 'center', fine: true, tone: 1 },
      { arrow: '^', x: x - 52, y: a + 22, size: 22, tone: 1 },
      { arrow: 'v', x: x + 52, y: a + 22, size: 22, tone: 1 },
      { t: sayFeet(me.heightCm), x, y: a + 60, size: 21, align: 'center', fine: true, tone: 1 },
      { t: kilo(me.kg), x, y: b, size: s, align: 'center', max: W * 0.46, tone: 1 },
      { t: 'kg', x, y: b + 32, size: 27, align: 'center', fine: true, tone: 1 },
      { arrow: '<', x: x - 52, y: b + 22, size: 22, tone: 1 },
      { arrow: '>', x: x + 52, y: b + 22, size: 22, tone: 1 },
    ], { quick });
    len.to = long(me.heightCm);
    c.left.to = (W - wide(me.kg)) / 2;
    c.right.to = (W + wide(me.kg)) / 2;
  };
  const cm = new Scrub($('#cm'), { min: 130, max: 210, step: 1, value: me.heightCm, px: -5, axis: 'y', label: 'Height', text: (v) => `${v} centimetres, ${sayFeet(v)}`, onInput: (v) => ((me.heightCm = v), all.body.here && words(true)) }),
    kg = new Scrub($('#kg'), { min: 35, max: 160, step: 0.5, value: me.kg, px: 4, axis: 'x', label: 'Weight', text: (v) => `${kilo(v)} kilograms`, onInput: (v) => ((me.kg = v), all.body.here && words(true)) });
  all.body = {
    cloths: [c],
    open: true,
    back: true,
    go: () => 'Continue',
    enter() {
      this.here = true;
      len.jump(H * 0.5);
      words(true);
      c.left.jump(c.left.to + 20);
      c.right.jump(c.right.to - 20);
      this.spots();
    },
    size() {
      words(true);
      this.spots();
    },
    spots() {
      lay($('#cm'), 0, 80, W, H * 0.36 - 80);
      lay($('#kg'), 0, H * 0.36, W, borderTop() - TOOTH - H * 0.36);
    },
    leave() {
      this.here = false;
    },
    tick(dt) {
      cm.tick(dt);
      kg.tick(dt);
      len.step(dt);
    },
  };
}

/* ---------- the hem goes down to the goal ---------- */
const TASSEL = (() => {
  const threads = Array.from({ length: 13 }, (_, i) => {
      const x = 14 + (i - 6) * 1.55,
        end = 14 + (i - 6) * 2.05,
        len = 70 - Math.abs(i - 6) * 0.7 - (i % 3) * 1.6;
      return `<path d="M${x.toFixed(1)} 27Q${(x + (i - 6) * 0.35).toFixed(1)} 44 ${end.toFixed(1)} ${len.toFixed(1)}" stroke="${['#E8437C', '#F2718F', '#B8185A', '#F58A5C'][(i * 5) % 4]}"/>`;
    }).join('');
  return `<svg viewBox="0 0 28 74" width="28" height="74" fill="none" stroke-width="2.1" stroke-linecap="round" aria-hidden="true"><path d="M14 0V12" stroke="#C98A2B" stroke-width="3"/>${threads}<path d="M5.5 27C5.5 17 9 11 14 11S22.5 17 22.5 27Z" fill="#D92F6E" stroke="none"/><path d="M9 25C9 18 10.5 14 12.5 13" stroke="#F8A3BC" stroke-width="1.8"/><rect x="4.5" y="24" width="19" height="6.5" rx="3.2" fill="#E9B64E" stroke="none"/><path d="M7 25.800H20" stroke="#FFF1C9" stroke-width="1.4"/></svg>`;
})();
const mark = { x: new Spring(0, 2.2, 0.9), y: new Spring(0, 2.6, 0.8), a: new Spring(0, 1.1, 0.16), was: 0 }; // the tassel on a hem
{
  const c = cloth('lilac', { gain: 0.8, pat: 3 }),
    drop = new Spring(80, 1.3, 0.75),
    end = new Spring(200, 1.3, 0.75),
    SAY = { 0.25: '¼ kg a week', 0.5: '½ kg a week', 0.75: '¾ kg a week', 1: '1 kg a week' },
    top = () => H * 0.44;
  c.edge = (x) => top() + drop.v * ((k) => k * k * (3 - 2 * k) * 0.35 + k * 0.65)(clamp(x / Math.max(20, end.v), 0, 1));
  const words = (quick) => {
    const t = target(),
      d = arrival(me.kg, t.pace),
      s = Math.min(W * 0.37, H * 0.175),
      y = H * 0.185,
      wide = c.mask.fit({ t: kilo(me.goalKg), size: s, max: W * 0.5 }).wide,
      when = me.goalKg >= me.kg ? 'Stay as you are' : d ? `by ${sayDate(d, d - Date.now() > 330 * 864e5 ? { month: 'long', year: 'numeric' } : undefined)}` : 'in your own time';
    c.set([
      { t: 'You want', x: TITLE, y, size: W * 0.085, fine: true, tone: 1 },
      { t: `${kilo(me.goalKg)}`, x: TITLE - 2, y: y + s * 0.83, size: s, max: W * 0.5, tone: 1 },
      { t: 'kg', x: TITLE + wide + 8, y: y + s * 0.83, size: s * 0.34, tone: 1 },
      { arrow: '>', x: W - TITLE - 12, y: y + s * 0.52, size: 26, tone: 1 },
      { arrow: '<', x: W - TITLE - 58, y: y + s * 0.52, size: 26, tone: 1 },
      { t: when, x: TITLE, y: y + s * 0.83 + W * 0.115, size: W * 0.085, fine: true, tone: 1, max: W - 2 * TITLE },
    ], { quick });
    drop.to = me.goalKg >= me.kg ? 0 : lerp(H * 0.05, H * 0.27, clamp((me.kg - me.goalKg) / Math.max(1, me.kg - healthyKg(me.heightCm)), 0, 1));
    end.to = W * clamp((t.weeks || 40) / 36, 0.16, 0.94);
    $('#speed').textContent = SAY[me.pace];
  };
  const to = new Scrub($('#to'), { min: 40, max: 80, step: 0.5, value: me.goalKg, px: 9, axis: 'x', label: 'Goal weight', text: (v) => `${kilo(v)} kilograms`, onInput: (v) => ((me.goalKg = v), all.goal.here && words(true)) }),
    pace = new Scrub($('#pace'), { min: 0.25, max: 1, step: 0.25, value: me.pace, px: 44, axis: 'x', label: 'Pace', text: (v) => SAY[v], onInput: (v) => ((me.pace = v), all.goal.here && words(true)) });
  all.goal = {
    cloths: [c],
    open: true,
    back: true,
    line: true,
    go: () => 'Continue',
    enter() {
      this.here = true;
      to.range(Math.min(healthyKg(me.heightCm), me.kg), me.kg);
      to.set(clamp(me.goalKg, to.min, to.max));
      me.goalKg = to.value;
      drop.jump(0);
      end.jump(W * 0.2);
      words(true);
      this.spots();
      $('#goal').hidden = $('#tag').hidden = true;
      mark.x.jump(end.v);
    },
    size() {
      words(true);
      this.spots();
    },
    spots() {
      lay($('#to'), 0, 80, W, top() - 90);
      lay($('#pace'), 0, borderTop() - TOOTH - 92, W, 84);
    },
    leave() {
      this.here = false;
    },
    tick(dt) {
      to.tick(dt);
      pace.tick(dt);
      drop.step(dt);
      end.step(dt);
      mark.x.to = end.to;
      mark.y.to = top() + drop.v;
    },
  };
}

/* ---------- four folded silks to choose from ---------- */
/** A question whose answers lie on each other as folded silks; the one that is chosen unfolds. */
function choices(name, { title, list, pick }) {
  const c = cloth('champagne', { gain: 0.8, pat: 0 }),
    hits = list.map((o, i) => {
      const b = make(`<button type="button" class="hit" aria-label="${o.label}"></button>`);
      $(`[data-step="${name}"]`).append(b);
      b.onclick = () => {
        if (all[name].done) return;
        all[name].done = true;
        buzz(8);
        pick(i);
        hits.forEach((h, k) => h.setAttribute('aria-pressed', k === i));
        c.bands.forEach((s, k) => {
          s.y0.to = k < i ? -H * 0.4 + k : k > i ? H + 40 + k : -40;
          s.y1.to = k < i ? -H * 0.3 : k > i ? H * 1.4 : H + 40;
          if (k === i) s.soft.to = 0;
        });
        c.gain.vel += 5;
        const o2 = list[i],
          t = ink(o2.dye);
        c.set([...o2.label2.map((l, k) => ({ t: l, x: TITLE, y: H * 0.45 + k * W * 0.12, size: W * 0.115, max: W - 2 * TITLE, tone: t })), ...(o2.icons || []).map((icon, k, a) => ({ icon, x: TITLE + 60 + k * 130, y: H * 0.45 + a.length * 0 + W * 0.36, size: 108, tone: t }))], { dur: 0.6, delay: 0.1 });
        after(name, still.matches ? 0.5 : 1.15, () => scenes.name === name && scenes.next());
      };
      return b;
    });
  const spread = (quick) => {
    const top = H * 0.205,
      high = (H - top) / list.length;
    c.bands = list.map((o, i) => band(top + i * high, top + (i + 1) * high, ...o.dye, { soft: 26, wind: o.wind ?? 0.7, pat: o.pat || 0 }));
    c.set([
      { t: title, x: TITLE, y: H * 0.15, size: W * 0.155, tone: 1 },
      ...list.flatMap((o, i) => {
        const mid = top + (i + 0.5) * high,
          t = ink(o.dye),
          s = W * 0.076,
          n = o.label2.length;
        return [...o.label2.map((l, k) => ({ t: l, x: TITLE + 4, y: mid + s * 0.34 + (k - (n - 1) / 2) * s * 1.12, size: s, fine: true, tone: t })), ...(o.icons || []).map((icon, k) => ({ icon, x: W - TITLE - 34 - k * 78, y: mid, size: 66, tone: t }))];
      }),
    ], { quick });
    hits.forEach((b, i) => lay(b, 0, top + i * high, W, high));
  };
  all[name] = {
    cloths: [c],
    back: true,
    enter() {
      this.done = false;
      spread(true);
    },
    size() {
      if (!this.done) spread(true);
    },
  };
}
choices('moves', {
  title: 'You move',
  list: ACTIVITY.map((x, i) => ({ label: x.label, label2: x.br.split('<br>'), dye: [['#CDEBDD', '#6FB6B4'], ['#FFE28C', '#F2A53C'], ['#FFA274', '#E2505E'], ['#E267AA', '#6E2C9C']][i], wind: [0.12, 0.7, 1.7, 3][i], pat: 0 })),
  pick: (i) => (me.activity = ACTIVITY[i].v),
});
choices('food', {
  title: 'You eat',
  list: DIETS.map((x, i) => ({ label: x.label, label2: [x.label], dye: [['#A6DB86', '#2F9A78'], ['#FFE9A0', '#F6B53C'], ['#F58A5C', '#B52C40'], ['#FFF6E2', '#EFC79A']][i], icons: [['green', 'mango'], ['egg', 'green'], ['fish', 'chicken'], ['curd', 'banana']][i], wind: 0.5, pat: [3, 2, 1, 2][i] })),
  pick: (i) => {
    me.diet = DIETS[i].v;
    day.items.length = 0; // the example day follows from what one eats
    past.kg.length = 0;
  },
});

/* ---------- what comes out ---------- */
{
  const c = cloth('sunset', { gain: 0.95, pat: 1 });
  all.target = {
    cloths: [c],
    back: true,
    go: () => 'Start',
    enter() {
      c.set([], { quick: true });
      this.size(false);
    },
    size(quick = true) {
      const t = plan(),
        s = Math.min(W * 0.36, H * 0.17),
        y = H * 0.31;
      c.set([
        { t: 'Every day', x: TITLE, y, size: W * 0.115 },
        { t: fmt(t.kcal), x: TITLE - 2, y: y + s * 0.88, size: s, max: W - 2 * TITLE },
        { t: 'calories', x: TITLE, y: y + s * 0.88 + W * 0.13, size: W * 0.115 },
        { t: `and ${t.protein} g protein`, x: TITLE, y: y + s * 0.88 + W * 0.26, size: W * 0.078, fine: true },
      ], { quick, dur: 1.3, delay: 0.55 });
    },
  };
}

/* ---------- today ---------- */
{
  const c = cloth('champagne', { gain: 0.62, held: 1, pat: 1 }),
    rows = $('#rows'),
    stripes = new Map(), // key of what was eaten → { band, btn }
    NEED = () => (H < 700 ? 38 : 44);
  let picked = null,
    end = 300;
  const f = new Spring(300, 1.2, 0.86); // where the weaving has got to
  c.edge = (x) => f.v + 0.9 * Math.sin(x * 0.13) + 0.7 * Math.sin(x * 0.41);
  const head = () => {
    const s = Math.min(W * 0.35, H * 0.165),
      y = Math.max(34, H * 0.05) + s * 0.72;
    return { s, y, top: y + W * 0.24 };
  };
  /** Where every stripe goes: as high as its calories, but never too low to read. */
  const plot = () => {
    const { top } = head(),
      room = borderTop() - TOOTH - top,
      n = day.items.length,
      l = left(),
      share = clamp(eaten() / plan().kcal, 0, 1),
      grown = picked ? 140 : 0,
      rest = n - (picked ? 1 : 0),
      all = clamp(Math.max(room * share - 17, rest * NEED() + grown), 0, room - 17 - (l > 0 ? 26 : 0)),
      each = Math.min(NEED(), rest ? (all - grown) / rest : NEED()),
      more = Math.max(0, all - grown - each * rest),
      sum = day.items.reduce((a, x) => a + (x.key === picked?.key ? 0 : x.kcal), 0) || 1;
    let y = top;
    const out = day.items.map((x) => {
      const h = x.key === picked?.key ? grown : each + (more * x.kcal) / sum,
        r = { x, y0: y, y1: y + h };
      y += h;
      return r;
    });
    // the gold hem has a place of its own under the last one
    if (n) out[n - 1].hem = y + 17;
    end = n ? y + 17 : top;
    return out;
  };
  const lookOf_ = (x) => (x.food.dish ? x.food.parts.map(([n]) => lookOf(n)) : Array(clamp(Math.ceil(x.n), 1, 4)).fill(x.food.id in MOTIFS ? x.food.id : lookOf(x.food.name)));
  const words = (list, opt) => {
    const { s, y } = head(),
      l = left(),
      p = proteinLeft();
    c.set([
      { t: fmt(Math.abs(l)), x: TITLE - 3, y, size: s, max: W - 2 * TITLE, tone: 1 },
      { t: l < 0 ? 'over today' : 'left today', x: TITLE, y: y + W * 0.112, size: W * 0.09, fine: true, tone: 1 },
      { t: p ? `${p} g protein to go` : 'Protein is done', x: TITLE, y: y + W * 0.18, size: W * 0.056, fine: true, tone: 1 },
      ...list.flatMap(({ x, y0, y1 }) => {
        const h = y1 - y0,
          t = ink(stripes.get(x.key).band.hex),
          big = x.key === picked?.key,
          size = big ? 32 : Math.min(21, h * 0.52),
          mid = (y0 + y1) / 2,
          own = big ? 50 : clamp(h - 9, 18, 46),
          name = twoLines(x.name)[0],
          wide = c.mask.fit({ t: name, size, fine: true }).wide,
          icons = lookOf_(x).slice(0, big ? 4 : clamp(Math.floor((W - 2 * TITLE - 62 - wide) / (own + 5)), 1, 3)),
          base = big ? y0 + 38 : mid + size * 0.33;
        const right = W - TITLE - 52;
        return [
          { t: name, x: TITLE, y: base, size, fine: true, tone: t, max: big ? W - 2 * TITLE : right - TITLE - 10 - icons.length * (own + 5) },
          { t: big ? `${fmt(x.kcal)} calories, ${Math.round(x.p)} g protein` : fmt(x.kcal), x: big ? TITLE : W - TITLE, y: big ? base + 27 : base, size: big ? 20 : size, align: big ? 'left' : 'right', fine: true, tone: t },
          ...icons.map((icon, i, a) => ({ icon, fine: true, x: big ? TITLE + own / 2 + i * (own + 7) : right - own / 2 - (a.length - 1 - i) * (own + 5), y: big ? base + 36 + own / 2 : mid, size: own, tone: t })),
        ];
      }),
    ], opt);
  };
  const arrange = ({ quick, slow, dur = 0.7 } = {}) => {
    const list = plot();
    for (const [key, s] of stripes)
      if (!day.items.some((x) => x.key === key)) {
        s.btn.remove();
        stripes.delete(key);
      }
    for (const { x, y0, y1, hem } of list) {
      let s = stripes.get(x.key);
      if (!s) {
        const look = x.food.dish ? lookOf(x.food.parts[0][0]) : x.food.id,
          btn = make('<button type="button" class="hit"></button>');
        s = { band: band(f.v, f.v, ...(DYE[look] || DYE[lookOf(x.food.name)]), { pat: [2, 3, 1, 4][x.key % 4] }), btn };
        rows.append(btn);
        btn.onclick = () => (buzz(8), all.today.pick(day.items.find((i) => i.key === x.key)));
        stripes.set(x.key, s);
      }
      s.btn.setAttribute('aria-label', `${x.name}, ${x.kcal} calories`);
      lay(s.btn, 0, y0, W, y1 - y0);
      for (const [k, v] of [['y0', y0], ['y1', hem || y1]]) {
        const p = s.band[k];
        p.hz = slow ? 0.62 : 1.5;
        if (quick) p.jump(v);
        else p.to = v;
      }
    }
    c.bands = list.map(({ x }) => stripes.get(x.key).band);
    f.hz = slow ? 0.62 : 1.5;
    if (quick) f.jump(end);
    else f.to = end;
    c.loose.to = borderTop() + 20 - end;
    words(list, { quick, dur });
  };
  all.today = {
    cloths: [c],
    open: true,
    enter(_, { drop = [] } = {}) {
      pretend();
      picked = null;
      this.held = false;
      const fresh = day.items.filter((x) => drop.includes(x.key));
      if (!fresh.length || still.matches) return arrange({ quick: true });
      // first the cloth as it was, then the new stripes
      const all = day.items;
      day.items = all.filter((x) => !fresh.includes(x));
      arrange({ quick: true });
      day.items = all;
      after('weave', 0.75, () => {
        arrange({ slow: true, dur: 1.3 });
        const from = f.v;
        tween('shuttle', 1.5, (x) => {
          const p = x * (4 + fresh.length),
            k = p % 1,
            way = Math.floor(p) % 2 ? -1 : 1;
          if (Math.floor(p) !== this.pass) buzz(6);
          this.pass = Math.floor(p);
          c.shuttle = [lerp(-70, W + 70, way > 0 ? k : 1 - k), Math.max(from, f.v) + 10, way, x < 1 ? 1 : 0];
        }, { curve: (x) => x });
      });
    },
    leave() {
      stop('weave');
      stop('shuttle');
      c.shuttle[3] = 0;
      show(undo, false);
    },
    size() {
      arrange({ quick: true });
    },
    pick(x) {
      if (!x) return;
      if (picked?.key === x.key) return this.done();
      picked = x;
      this.held = true;
      show(undo, false);
      $('#many').textContent = this.amount(x);
      arrange();
      chrome();
    },
    amount: (x) => (x.n % 1 ? (x.n > 1 ? `${Math.floor(x.n)}½` : '½') : x.n),
    step(d) {
      const n = clamp(picked.n + d * (picked.n + d < 1 || picked.n < 1 ? 0.5 : 1), 0.5, 12);
      if (n === picked.n) return;
      picked = change(picked, n);
      $('#many').textContent = this.amount(picked);
      arrange({ dur: 0.4 });
    },
    out() {
      const x = picked;
      remove(x);
      this.done();
      undoLine(undo, `${x.name} removed`, () => {
        putBack();
        arrange();
      });
    },
    done() {
      picked = null;
      this.held = false;
      arrange();
      chrome();
    },
    tap() {
      if (picked) this.done();
    },
    get busy() {
      return !!picked;
    },
    /** The threads that are left can be played. */
    down: (_x, y) => y > f.v + 12 && y < borderTop() - TOOTH,
    move(dx, _dy, x) {
      const from = Math.floor((x - dx) / STRING),
        to = Math.floor(x / STRING),
        s = Math.sign(dx);
      for (let i = from; i !== to; i += s) strings.pluck((i + 0.5) * STRING, s * clamp(180 + Math.abs(dx) * 40, 200, 760));
      if (from !== to) buzz(3);
    },
    tick(dt) {
      f.step(dt);
      c.held = smooth(0.8, 1, fall.u);
    },
  };
  $$('[data-amount]').forEach((b) => (b.onclick = () => (buzz(8), all.today.step(+b.dataset.amount))));
  $('[data-remove]').onclick = () => (buzz(8), all.today.out());
  $('#ok').onclick = () => (buzz(8), all.today.done());
}

/* ---------- meals: folded silks, one for every dish that fits ---------- */
{
  const c = cloth('champagne', { gain: 0.7, pat: 0 }),
    folds = $('#folds');
  let list = [];
  const hits = [0, 1, 2, 3].map((i) => {
      const b = make('<button type="button" class="hit"></button>');
      folds.append(b);
      b.onclick = () => (buzz(8), all.meals.look(i));
      return b;
    }),
    turns = ['Earlier meal', 'Later meal'].map((label, i) => {
      const b = make(`<button type="button" class="hit" aria-label="${label}"></button>`);
      folds.append(b);
      b.onclick = () => (buzz(8), all.meals.meal((all.meals.m + (i ? 1 : 3)) % 4));
      return b;
    });
  const dyes = new Map(),
    dyeOf = (d) => dyes.get(d) || DYE.green,
    dress = () => {
      dyes.clear();
      const worn = new Set();
      for (const d of list) {
        const all = [...d[2].map(([n]) => lookOf(n)), 'green', 'berry', 'fish'],
          k = all.find((x) => DYE[x] && !worn.has(x));
        worn.add(k);
        dyes.set(d, DYE[k]);
      }
    },
    top = () => Math.max(150, H * 0.185),
    icons = (d) => [...new Set(d[2].map(([n]) => lookOf(n)))].slice(0, 3);
  /** All of them on each other. */
  const stack = (opt) => {
    const t = top(),
      high = (borderTop() - TOOTH - 6 - t) / Math.max(1, list.length),
      s = W * 0.066;
    list.forEach((d, i) => {
      const b = c.bands[i];
      b.y0.to = t + i * high;
      b.y1.to = t + (i + 1) * high;
      b.soft.to = Math.min(26, high * 0.24);
      if (opt?.quick) for (const k of ['y0', 'y1', 'soft']) b[k].jump(b[k].to);
    });
    c.set([
      { t: MEALS[all.meals.m], x: TITLE - 2, y: t - H * 0.045, size: W * 0.18, max: W - 130, tone: 1 },
      { arrow: '<', x: W - TITLE - 58, y: t - H * 0.045 - W * 0.055, size: 26, tone: 1 },
      { arrow: '>', x: W - TITLE - 12, y: t - H * 0.045 - W * 0.055, size: 26, tone: 1 },
      ...list.flatMap((d, i) => {
        const mid = t + (i + 0.5) * high,
          tone = ink(dyeOf(d)),
          own = Math.min(58, high * 0.5),
          name = twoLines(d[0])[0],
          wide = c.mask.fit({ t: name, size: s, fine: true }).wide,
          pics = icons(d).slice(0, clamp(Math.floor((W - 2 * TITLE - 14 - wide) / (own + 6)), 1, 3));
        return [
          { t: name, x: TITLE + 2, y: mid - s * 0.06, size: s, fine: true, tone, max: W - 2 * TITLE - 14 - pics.length * (own + 6) },
          { t: `${fmt(d[1][0])} calories`, x: TITLE + 2, y: mid + s * 0.98, size: s * 0.76, fine: true, tone },
          ...pics.map((icon, k) => ({ icon, x: W - TITLE - own / 2 - (pics.length - 1 - k) * (own + 6), y: mid, size: own, tone })),
        ];
      }),
    ], opt);
    hits.forEach((b, i) => {
      b.hidden = !list[i];
      if (!list[i]) return;
      b.setAttribute('aria-label', `${list[i][0]}, ${list[i][1][0]} calories`);
      lay(b, 0, t + i * high, W, high);
    });
    turns.forEach((b, i) => {
      b.hidden = false;
      lay(b, i ? W - 60 : W - 120, t - H * 0.045 - W * 0.055 - 40, 60, 80);
    });
  };
  all.meals = {
    cloths: [c],
    m: 3,
    near: -1,
    go() {
      return this.near < 0 ? '' : 'I’ll eat this';
    },
    get back() {
      return this.near < 0 ? null : () => this.far();
    },
    get busy() {
      return this.near >= 0;
    },
    enter() {
      pretend();
      this.near = -1;
      this.meal(nextMeal(), true);
    },
    size() {
      if (this.near >= 0) this.look(this.near, true);
      else stack({ quick: true });
    },
    meal(m, quick) {
      this.m = m;
      list = dishesFor(m).slice(0, 4);
      dress();
      c.bands = list.map((d, i) => band(H + 30 + i * 40, H + 60 + i * 40, ...dyeOf(d), { soft: 20, wind: 0.45, pat: [3, 2, 1, 4][i] }));
      stack({ quick });
      if (!quick) c.gain.vel += 3;
    },
    look(i, quick) {
      const d = list[i];
      if (!d) return;
      this.near = i;
      c.bands.forEach((b, k) => {
        b.y0.to = k < i ? -160 - (i - k) * 200 : k > i ? H + 40 + (k - i) * 200 : -40;
        b.y1.to = k < i ? -44 - (i - k - 1) * 200 : k > i ? H + 160 + (k - i) * 200 : H + 40;
        b.soft.to = k === i ? 0 : 24;
        b.wind.to = k === i ? 1.35 : 0.45;
        if (quick) for (const q of ['y0', 'y1', 'soft', 'wind']) b[q].jump(b[q].to);
      });
      c.gain.vel += 4;
      const [a, b] = twoLines(d[0]),
        tone = ink(dyeOf(d)),
        pics = icons(d),
        own = Math.min((W - 2 * TITLE - 20) / 3, H * 0.15),
        words = a.split(' '),
        split = a.length > 12 && words.length > 1,
        cut = split ? Math.ceil(words.length / 2) : 0,
        name = split ? [words.slice(0, cut).join(' '), words.slice(cut).join(' ')] : [a],
        s = W * 0.155,
        y = H * 0.24 + own;
      c.set([
        ...pics.map((icon, k) => ({ icon, x: TITLE + own / 2 + k * (own + 12), y: H * 0.135 + own / 2, size: own, tone })),
        ...name.map((t, k) => ({ t, x: TITLE - 1, y: y + k * s * 0.92, size: s, tone, max: W - 2 * TITLE })),
        { t: b, x: TITLE, y: y + name.length * s * 0.92 - s * 0.22, size: W * 0.066, fine: true, tone, max: W - 2 * TITLE },
        { t: `${fmt(d[1][0])} calories`, x: TITLE, y: y + name.length * s * 0.92 + W * 0.105, size: W * 0.092, fine: true, tone },
        { t: `${Math.round(d[1][1])} g protein`, x: TITLE, y: y + name.length * s * 0.92 + W * 0.2, size: W * 0.066, fine: true, tone },
      ], { quick, dur: 0.75, delay: 0.05 });
      for (const h of [...hits, ...turns]) h.hidden = true;
      stage.classList.toggle('light', !tone);
      chrome();
    },
    far() {
      this.near = -1;
      for (const b of c.bands) b.wind.to = 0.45;
      stack({ dur: 0.7 });
      stage.classList.remove('light');
      chrome();
    },
    swipe(d) {
      this.look((this.near + d + list.length) % list.length);
    },
    press() {
      const item = fromDish(list[this.near], this.m);
      add([item]);
      day.items.sort((a, b) => a.meal - b.meal);
      scenes.go('today', { drop: [item.key] });
    },
  };
}

/* ---------- add: every food is a spool, its thread runs up into a small cloth ---------- */
{
  const c = cloth('champagne', { gain: 0.5, pat: 1, loose: 24 }),
    field = $('#type'),
    box = $('#spools'),
    HEAD = 104,
    foot = new Spring(HEAD + 20, 1.5, 0.8),
    bands = new Map(),
    pulled = make('<svg class="pulled" aria-hidden="true"></svg>');
  box.append(pulled);
  c.edge = () => foot.v;
  let spools = [],
    found = [],
    size = 60;
  /** What stands there: foods that begin like the word being typed, then the usual ones. */
  const stand = (hints, quick) => {
    const rows = H < 720 ? 3 : 4,
      list = [...new Set([...hints, ...usual(rows * 3)])].slice(0, rows * 3),
      top = Math.max(H * 0.34, 236),
      high = (borderTop() - TOOTH - 4 - top) / rows,
      wide = (W - 20) / 3;
    size = Math.min(72, high * 0.62);
    const old = new Map(spools.map((s) => [s.f, s]));
    spools = list.map((f, i) => {
      const x = 10 + ((i % 3) + 0.5) * wide,
        y = top + Math.floor(i / 3) * high + high * 0.40;
      let s = old.get(f);
      if (!s) {
        const btn = make(`<button type="button" class="hit">${f.name.replace(' sabzi', '').replace(' curry', '').replace('Chicken biryani', 'Biryani').replace('Masala dosa', 'Dosa').replace('Protein shake', 'Shake')}</button>`);
        btn.setAttribute('aria-label', f.name);
        btn.onclick = () => (buzz(8), more(f));
        box.append(btn);
        s = { f, btn, x: new Spring(x, 1.6, 0.85), y: new Spring(y, 1.6, 0.85), r: new Spring(0, 1.8, 0.62), spin: new Spring(0, 0.9, 0.75) };
      }
      old.delete(f);
      s.x.to = x;
      s.y.to = y;
      s.r.to = 1;
      if (quick) for (const k of ['x', 'y']) s[k].jump(s[k].to);
      lay(s.btn, x - wide / 2, y - high * 0.40, wide, high);
      return s;
    });
    for (const s of old.values()) s.btn.remove();
    if (loom.ok) loom.pictures(spools.map((s) => s.f.id));
  };
  /** The small cloth: a stripe for every food in the text. */
  const serve = (quick) => {
    const got = read(field.value);
    found = got.found;
    const hints = like(got.rest).filter((f) => !found.some((x) => x.food === f));
    all.add.hint = hints[0];
    if (hints.map((f) => f.id).join() !== all.add.hints) stand(hints, quick);
    all.add.hints = hints.map((f) => f.id).join();
    const room = Math.max(H * 0.34, 236) - HEAD - 34,
      each = Math.min(44, room / Math.max(1, found.length));
    let fresh = false;
    for (const id of bands.keys()) if (!found.some((x) => x.food.id === id)) bands.delete(id);
    c.bands = found.map(({ food: f }, i) => {
      let b = bands.get(f.id);
      if (!b) {
        b = band(foot.v, foot.v, ...(DYE[f.id] || DYE.green), { pat: [2, 3, 1, 4][i % 4] });
        bands.set(f.id, b);
        fresh = true;
        const s = spools.find((x) => x.f === f);
        if (s) s.spin.to += 2 * Math.PI;
      }
      b.y0.to = HEAD + i * each;
      b.y1.to = HEAD + (i + 1) * each;
      return b;
    });
    foot.to = HEAD + found.length * each + 20;
    if (quick) {
      foot.jump(foot.to);
      for (const b of c.bands) for (const k of ['y0', 'y1']) b[k].jump(b[k].to);
    }
    const kcal = found.reduce((a, x) => a + Math.round(x.food.kcal * x.n), 0);
    all.add.kcal = found.length ? kcal : 0;
    c.set(found.flatMap(({ food: f, n }, i) => {
      const y = HEAD + (i + 0.5) * each,
        t = ink(bands.get(f.id).hex),
        s = Math.min(21, each * 0.52),
        own = Math.min(34, each - 8);
      return [
        { icon: f.id, x: TITLE + own / 2, y, size: own, tone: t },
        { t: count(f, n), x: TITLE + own + 12, y: y + s * 0.33, size: s, fine: true, tone: t, max: W - 200 },
        { t: fmt(Math.round(f.kcal * n)), x: W - TITLE - 46, y: y + s * 0.33, size: s, fine: true, align: 'right', tone: t },
        { t: '–', x: W - TITLE - 4, y: y + 9, size: 30, fine: true, align: 'right', tone: t },
      ];
    }), { quick, dur: 0.5 });
    less.forEach((b, i) => {
      b.hidden = !found[i];
      if (!found[i]) return;
      b.setAttribute('aria-label', `Less ${found[i].food.name}`);
      lay(b, W - 72, HEAD + i * each, 72, each);
    });
    if (fresh && !quick && !still.matches) {
      const y = foot.to - 14;
      tween('shuttle', 0.55, (x) => (c.shuttle = [lerp(-60, W + 60, x), y, 1, x < 1 ? 1 : 0]), { curve: (x) => x });
    }
    chrome();
  };
  const less = Array.from({ length: 8 }, (_, i) => {
    const b = make('<button type="button" class="hit" hidden></button>');
    box.append(b);
    b.onclick = () => {
      buzz(8);
      const x = found[i];
      x.n -= x.n > 1 ? 1 : x.n;
      write(found.filter((y) => y.n > 0));
    };
    return b;
  });
  const more = (f) => {
    const list = read(field.value).found,
      same = list.find((x) => x.food === f),
      s = spools.find((x) => x.f === f);
    if (same) same.n = same.n < 1 ? 1 : same.n + 1;
    else list.push({ food: f, n: 1 });
    if (s && same) s.spin.to += 2 * Math.PI;
    write(list);
  };
  const write = (list) => {
    field.value = list.map((x) => (x.n === 1 ? x.food.name.toLowerCase() : count(x.food, x.n))).join(', ');
    serve();
  };
  field.addEventListener('input', () => serve());
  field.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    if (all.add.hint) more(all.add.hint);
    field.blur();
  });
  all.add = {
    cloths: [c],
    open: true,
    kcal: 0,
    hints: '-',
    on: '.ask',
    go() {
      return this.kcal ? `Add ${fmt(this.kcal)} calories` : '';
    },
    back: () => scenes.go(MAIN.includes(scenes.before) ? scenes.before : 'today'),
    enter() {
      pretend();
      field.value = '';
      bands.clear();
      this.hints = '-';
      for (const s of spools) s.r.jump(0);
      serve(true);
      spools.forEach((s, i) => {
        s.r.jump(still.matches ? 1 : 0);
        s.r.to = 0;
        after(s, still.matches ? 0 : 0.25 + i * 0.03, () => (s.r.to = 1));
      });
    },
    leave() {
      field.blur();
      stop('shuttle');
      c.shuttle[3] = 0;
    },
    size() {
      this.hints = '-';
      serve(true);
    },
    press() {
      const items = found.map((x) => portion(x.food, x.n, nextMeal()));
      add(items);
      scenes.go('today', { drop: items.map((x) => x.key) });
    },
    busy: true,
    tick(dt) {
      foot.step(dt);
      for (const s of spools) for (const k of ['x', 'y', 'r', 'spin']) s[k].step(dt);
      const gold = rgb('#FFDF9C'),
        dark = rgb('#5A1030');
      for (const s of spools) {
        const d = DYE[s.f.id] || DYE.green;
        s.look ||= [rgb(d[0]), rgb(d[1]), ink(d) ? dark : gold];
        s.btn.style.opacity = clamp(s.r.v, 0, 1);
      }
    },
    draw() {
      spools.forEach((s, i) => s.r.v > 0.02 && loom.spool(i, s.x.v, s.y.v, size * (0.6 + 0.4 * s.r.v), ...s.look, s.spin.v));
    },
    /** The threads from the spools up to the cloth. */
    lines() {
      pulled.setAttribute('viewBox', `0 0 ${W} ${H}`);
      const now = found.map(({ food: f }) => spools.find((s) => s.f === f)).filter(Boolean);
      while (pulled.childElementCount < now.length * 2) pulled.append(document.createElementNS('http://www.w3.org/2000/svg', 'path'));
      [...pulled.children].forEach((p, i) => {
        const s = now[i >> 1];
        if (!s) return p.setAttribute('d', '');
        const run = clamp(1 - Math.abs(s.spin.to - s.spin.v) / 6.28, 0, 1),
          x = s.x.v + size * 0.225,
          y = s.y.v - size * 0.26,
          end = foot.v + 2,
          top = lerp(y, end, smooth(0, 0.45, run)),
          sway = Math.sin(run * 26) * (1 - run) * 7,
          off = i % 2 ? 0 : 6;
        p.setAttribute('d', `M${x + off} ${y + off * 1.5}Q${x + 5 + sway + off} ${(y + top) / 2 + off} ${x + 3 + off} ${top + off * 1.5}`);
        p.style.cssText = i % 2 ? `stroke:${(DYE[s.f.id] || DYE.green)[1]};stroke-width:2.2` : 'stroke:rgba(67,16,31,.16);stroke-width:3';
      });
    },
  };
}

/* ---------- train: as many pleats as repetitions, and a rest is a curtain that goes up ---------- */
const REST_SPEED = 8; // a rest goes by eight times as fast here
{
  const c = cloth('peacock', { gain: 0.8, pat: 0 }),
    rest = cloth('sunset', { gain: 0.95, pat: 1, on: false }),
    kgBox = $('#wkg'),
    repBox = $('#wreps'),
    stopIt = $('#leave');
  rest.edge = () => H;
  let mode = 'list',
    goes = 0,
    whole = 1;
  const kgs = new Scrub(kgBox, { min: 2.5, max: 250, step: 2.5, value: 60, px: 16, axis: 'x', label: 'Weight', text: (v) => `${v} kilograms`, onInput: (v, first) => {
      if (mode !== 'set' || first) return;
      move().kg = v;
      all.train.words(true);
    } }),
    reps = new Scrub(repBox, { min: 1, max: 30, step: 1, value: 8, px: 16, axis: 'x', label: 'Reps', text: (v) => `${v} reps`, onInput: (v, first) => {
      if (mode !== 'set' || first) return;
      move().reps = v;
      c.pleats.to = v;
      all.train.words(true);
    } });
  const LIST = [['#8BE0CB', '#2A8FA8'], ['#7FB8F2', '#3A55C6'], ['#B79BEF', '#6440B8'], ['#F29ACB', '#A83C94']];
  all.train = {
    cloths: [c, rest],
    go: () => ({ set: gym.set + 1 === move()?.sets ? 'Last set done' : `Set ${gym.set + 1} done`, rest: 'Skip rest', over: 'Close' })[mode] || '',
    start: () => (mode === 'list' ? 'Start' : ''),
    get busy() {
      return mode === 'set' || mode === 'rest';
    },
    enter() {
      pretend();
      if (mode === 'over') mode = 'list';
      if (mode === 'list') startWorkout();
      this.show(true);
    },
    size() {
      this.show(true);
    },
    show(quick) {
      const list = mode === 'list',
        set = mode === 'set';
      c.pleat.to = mode === 'set' || mode === 'rest' ? 1 : 0;
      c.gain.to = c.pleat.to ? 0.32 : 0.8;
      if (quick) for (const k of ['pleat', 'gain']) c[k].jump(c[k].to);
      const y0 = H * 0.30,
        foot = borderTop() - ribbon.high - 40 - TOOTH - 8,
        high = Math.min(84, (foot - y0) / 4);
      if (!c.bands.length || quick) c.bands = LIST.map((d, i) => band(y0 + i * high, y0 + i * high, ...d, { pat: [3, 2, 1, 4][i], wind: 0.8 }));
      c.bands.forEach((b, i) => {
        b.y0.to = list ? y0 + i * high : H + 60 + i;
        b.y1.to = list ? y0 + (i + 1) * high : H + 60 + i;
        if (quick) for (const k of ['y0', 'y1']) b[k].jump(b[k].to);
      });
      kgBox.hidden = repBox.hidden = !set;
      stopIt.hidden = !(set || mode === 'rest');
      if (set) {
        c.pleats.to = move().reps;
        kgs.set(move().kg);
        reps.set(move().reps);
        lay(kgBox, 0, H * 0.26, W, H * 0.29);
        lay(repBox, 0, H * 0.56, W, borderTop() - H * 0.56 - 20);
      }
      this.words(quick);
      if (scenes.live === 'train') chrome();
    },
    words(quick) {
      if (mode === 'list') {
        const y0 = H * 0.30,
          foot = borderTop() - ribbon.high - 40 - TOOTH - 8,
          high = Math.min(84, (foot - y0) / 4),
          big = Math.min(W * 0.36, H * 0.19);
        c.set([
          { t: 'Legs', x: TITLE - 3, y: y0 - H * 0.055, size: big },
          ...gym.moves.flatMap((m, i) => {
            const y = y0 + (i + 0.5) * high + 8,
              t = ink(LIST[i]);
            return [
              { t: m.name, x: TITLE, y, size: 24, fine: true, tone: t, max: W - 2 * TITLE - 80 },
              { t: `${m.sets} × ${m.reps}`, x: W - TITLE, y, size: 24, align: 'right', fine: true, tone: t },
            ];
          }),
        ], { quick });
      } else if (mode === 'over') {
        const kg = gym.moves.reduce((a, m) => a + m.sets * m.reps * m.kg, 0),
          s = W * 0.31;
        c.set([
          { t: 'Legs', x: TITLE - 2, y: H * 0.24, size: W * 0.25 },
          { t: 'are done', x: TITLE, y: H * 0.24 + W * 0.15, size: W * 0.14 },
          { t: fmt(kg), x: TITLE - 2, y: H * 0.62, size: s, max: W - 2 * TITLE },
          { t: 'kg lifted', x: TITLE, y: H * 0.62 + W * 0.12, size: W * 0.09, fine: true },
        ], { quick, dur: 1.1 });
      } else {
        const m = move(),
          s = Math.min(W * 0.43, H * 0.2),
          x = W / 2,
          a = H * 0.27 + s * 0.72,
          b = H * 0.72,
          n = m.sets,
          gap = 34;
        c.set([
          { t: m.name, x: TITLE, y: Math.max(96, H * 0.13), size: W * 0.084, fine: true, max: W - 2 * TITLE },
          ...Array.from({ length: n }, (_, i) => ({ icon: i < gym.set ? 'done' : i === gym.set ? 'now' : 'next', x: TITLE + 13 + i * gap, y: Math.max(96, H * 0.13) + 34, size: 26 })),
          { t: `${m.kg}`, x, y: a, size: s, align: 'center', max: W - 130 },
          { arrow: '<', x: TITLE + 12, y: a - s * 0.32, size: 27 },
          { arrow: '>', x: W - TITLE - 12, y: a - s * 0.32, size: 27 },
          { t: 'kg', x, y: a + W * 0.105, size: W * 0.095, align: 'center', fine: true },
          { t: `${m.reps}`, x, y: b, size: s * 0.72, align: 'center' },
          { arrow: '<', x: x - 104, y: b - s * 0.23, size: 24 },
          { arrow: '>', x: x + 104, y: b - s * 0.23, size: 24 },
          { t: 'reps', x, y: b + W * 0.09, size: W * 0.08, align: 'center', fine: true },
        ], { quick });
      }
    },
    press() {
      if (mode === 'over') {
        mode = 'list';
        startWorkout();
        return this.show();
      }
      if (mode === 'rest') return this.up();
      // a set is done
      whole = move().rest;
      const next = setDone();
      buzz(14);
      c.gain.vel += 5;
      if (next === 'end') {
        mode = 'over';
        return this.show();
      }
      mode = 'rest';
      goes = whole;
      rest.on = true;
      stop('up');
      this.time(next);
      tween('curtain', still.matches ? 0.01 : 0.7, (x) => (rest.y = -(H + 40) * (1 - x)), {
        curve: ease.out,
        end: () => this.show(true), // what comes next is already there, behind it
      });
      chrome();
      kgBox.hidden = repBox.hidden = true;
    },
    begin() {
      mode = 'set';
      c.gain.vel += 4;
      this.show();
    },
    /** The curtain says how long, near its hem, so that one can read it until it has gone up. */
    time(next) {
      const s = Math.min(W * 0.4, H * 0.2),
        y = H * 0.74;
      if (next) this.next = next === 'move' ? `Next: ${move().name}` : `Set ${gym.set + 1} is next`;
      const t = clock(goes);
      if (t === this.said && !next) return;
      this.said = t;
      rest.set([
        { t: 'Rest', x: TITLE, y: y - s * 0.86, size: W * 0.13 },
        { t, x: TITLE - 2, y, size: s, max: W - 2 * TITLE },
        { t: this.next, x: TITLE, y: y + W * 0.12, size: W * 0.068, fine: true, max: W - 2 * TITLE },
      ], { quick: true });
    },
    up() {
      goes = 0;
      const from = rest.y;
      mode = 'set';
      buzz(24);
      tween('up', still.matches ? 0.01 : 0.45, (x) => (rest.y = lerp(from, -H - 60, x)), { curve: ease.in, end: () => ((rest.on = false), rest.mask.free()) });
      this.show(true);
    },
    out() {
      mode = 'list';
      startWorkout();
      if (rest.on) this.upNow();
      this.show();
    },
    upNow() {
      stop('curtain');
      const from = rest.y;
      tween('up', 0.4, (x) => (rest.y = lerp(from, -H - 60, x)), { curve: ease.in, end: () => ((rest.on = false), rest.mask.free()) });
    },
    leave() {
      stop('curtain');
      if (mode === 'rest') rest.y = Math.max(rest.y, -H);
    },
    tick(dt) {
      kgs.tick(dt);
      reps.tick(dt);
      if (mode !== 'rest' || Math.abs(rest.y) > H) return;
      if (rest.y < -1 && goes === whole) return; // still coming down
      goes = Math.max(0, goes - dt * REST_SPEED);
      rest.y = -(H * 0.56) * smooth(0, 1, 1 - goes / whole) - 0.001;
      this.time();
      if (!goes) this.up();
    },
  };
  begin.onclick = () => (buzz(10), all.train.begin());
  stopIt.onclick = () => (buzz(8), all.train.out());
}

/* ---------- progress: the hem is the line ---------- */
{
  const c = cloth('lilac', { gain: 0.6, pat: 3, loose: 26 }),
    N = 128,
    at = new Float32Array(N),
    was = new Float32Array(N),
    to = new Float32Array(N),
    tag = $('#tag'),
    goal = $('#goal'),
    tassel = $('#tassel');
  let tab = 'kg',
    u = 1; // where along the weeks one looks
  tassel.innerHTML = TASSEL;
  c.edge = (_x, k) => at[Math.round(k * (N - 1))];
  const ribbons = Array.from({ length: 14 }, () => new Spring(0, 1.5, 0.75)),
    lengths = new Float32Array(14),
    line = new Spring(600, 1.4, 0.85), // where the goal's thread hangs
    top = () => Math.max(H * 0.42, Math.max(78, H * 0.095) + Math.min(W * 0.34, H * 0.155) * 0.74 + W * 0.17 + 74),
    low = () => borderTop() - TOOTH - 96;
  const near = (list, k) => {
    const x = k * (list.length - 1),
      i = Math.min(list.length - 2, Math.floor(x));
    return lerp(list[i], list[i + 1], x - i);
  };
  const TABS = {
    kg: {
      list: () => past.trend,
      range: () => [Math.min(me.goalKg, now() - 1), past.trend[0]],
      y: (v, [a, b]) => lerp(low(), top(), (v - a) / (b - a)),
      hem: (k, r) => TABS.kg.y(near(past.trend, k), r),
      goal: () => [me.goalKg, `${kilo(me.goalKg)} kg`],
      say: () => [`${one(now())}`, 'kg', lostSoFar() > 0 ? `${one(lostSoFar())} kg lighter in six weeks` : 'The same as six weeks ago', arrival() ? `${kilo(me.goalKg)} kg around ${sayDate(arrival())}` : 'You’re at your goal'],
      day: (i) => (i === DAYS - 1 ? 'Today' : sayDate(dateOf(i), { day: 'numeric', month: 'short' })),
      at: (v) => `${one(v)} kg`,
    },
    kcal: {
      list: () => past.kcal.slice(-14),
      range: () => [0, Math.max(plan().kcal * 1.2, ...past.kcal.slice(-14))],
      y: (v, [, b]) => lerp(top() - 16, borderTop() - TOOTH - 60, v / b), // every day is a ribbon: a longer one is more food
      hem: () => top() - 16,
      goal: () => [plan().kcal, ''],
      say: () => [fmt(Math.round(past.kcal.slice(-8, -1).reduce((a, b) => a + b, 0) / 70) * 10), '', 'calories a day this week', `Your target is ${fmt(plan().kcal)}`],
      day: (i) => (i === 13 ? 'Today' : sayDate(dateOf(DAYS - 14 + i), { day: 'numeric', month: 'short' })),
      at: (v) => fmt(v),
    },
    lift: {
      list: () => past.lift,
      range: () => [past.lift[0] - 6, past.lift.at(-1)],
      y: (v, [a, b]) => lerp(low(), top(), (v - a) / (b - a)),
      hem: (k, r) => TABS.lift.y(near(past.lift, k), r),
      goal: () => null,
      say: () => [`${past.lift.at(-1)}`, 'kg', 'on the barbell squat', `${past.lift.at(-1) - past.lift[0]} kg more in six weeks`],
      day: (i) => (i === 11 ? 'Now' : sayDate(dateOf(Math.round((i / 11) * (DAYS - 1))), { day: 'numeric', month: 'short' })),
      at: (v) => `${v} kg`,
    },
  };
  const index = () => {
    const n = TABS[tab].list().length;
    return tab === 'kcal' ? Math.min(n - 1, Math.floor(u * n)) : Math.round(u * (n - 1));
  };
  const hem = (quick) => {
    const t = TABS[tab],
      r = t.range(),
      g = t.goal();
    was.set(at);
    for (let i = 0; i < N; i++) to[i] = t.hem(i / (N - 1), r);
    line.to = g ? t.y(g[0], r) : H + 40;
    goal.firstElementChild.textContent = g?.[1] || '';
    ribbons.forEach((b, i) => {
      b.to = tab === 'kcal' ? t.y(past.kcal[DAYS - 14 + i], r) - top() + 16 : 0;
      if (quick) b.jump(b.to);
      else if (b.to) b.vel = -i * 14; // one after the other
    });
    if (quick) {
      at.set(to);
      line.jump(line.to);
      return void stop('hem');
    }
    tween('hem', 0.8, (x) => {
      for (let i = 0; i < N; i++) at[i] = lerp(was[i], to[i], clamp(x * 1.25 - (i / N) * 0.25, 0, 1));
    });
  };
  const words = (opt) => {
    const [big, unit, a, b] = TABS[tab].say(),
      s = Math.min(W * 0.34, H * 0.155),
      y = Math.max(78, H * 0.095) + s * 0.74,
      wide = c.mask.fit({ t: big, size: s, max: W - 2 * TITLE - (unit ? 62 : 0) }).wide;
    c.set([
      { t: big, x: TITLE - 2, y, size: s, max: W - 2 * TITLE - (unit ? 62 : 0), tone: 1 },
      { t: unit, x: TITLE + wide + 8, y, size: s * 0.38, tone: 1 },
      { t: a, x: TITLE, y: y + W * 0.096, size: W * 0.062, fine: true, tone: 1, max: W - 2 * TITLE },
      { t: b, x: TITLE, y: y + W * 0.17, size: W * 0.062, fine: true, tone: 1, max: W - 2 * TITLE },
    ], opt);
  };
  const place = () => {
    const n = N - 1,
      x = tab === 'kcal' ? ((index() + 0.5) / 14) * W : u * W,
      px = clamp(x, 18, W - 18);
    mark.x.to = px;
    mark.y.to = tab === 'kcal' ? at[0] + ribbons[index()].v - 4 : at[Math.round((px / W) * n)];
  };
  /** The day under the tassel, in words beside it. */
  const sayDay = () => {
    const t = TABS[tab],
      i = index();
    tag.textContent = `${t.day(i)}, ${t.at(t.list()[i])}`;
  };
  all.progress = {
    under: true,
    cloths: [c],
    open: true,
    line: true,
    enter(was_) {
      pretend();
      past.kcal[DAYS - 1] = eaten();
      u = 1;
      c.right.jump(W + 30);
      c.loose.to = 26;
      $('.tabs').hidden = goal.hidden = tag.hidden = false;
      this.show('kg', was_ !== 'later');
      mark.x.jump(W - 18);
      place();
      mark.y.jump(mark.y.to);
      mark.a.vel = 3;
    },
    size() {
      hem(true);
      words({ quick: true });
      place();
    },
    show(t, quick) {
      tab = t;
      for (const b of $$('[data-show]')) b.setAttribute('aria-selected', b.dataset.show === t);
      hem(quick);
      words({ quick });
      goal.hidden = !TABS[t].goal();
      c.loose.to = t === 'kcal' ? 0 : 26;
      sayDay();
      if (!quick) c.gain.vel += 3;
    },
    down(x, y) {
      if (y < top() - 60 || y > borderTop() - TOOTH) return false;
      this.move(0, 0, x);
      return true;
    },
    move(_dx, _dy, x) {
      const was_ = index();
      u = clamp(x / W, 0, 1);
      if (index() === was_) return;
      buzz(3);
      sayDay();
    },
    tick(dt) {
      line.step(dt);
      ribbons.forEach((b, i) => {
        b.step(dt);
        lengths[i] = Math.max(0, b.v);
      });
      place();
    },
    draw: (at_) => lengths.some((v) => v > 1) && loom.days(at[0] - 7, lengths, line.v, at_),
    drawLine() {
      goal.style.transform = `translate(0,${line.v.toFixed(1)}px)`;
      const w = tag.offsetWidth,
        x = clamp(mark.x.v - w / 2, TITLE, W - TITLE - w);
      let y = 1e4;
      for (let i = Math.floor(((x - 6) / W) * (N - 1)); i <= ((x + w + 6) / W) * (N - 1); i++) y = Math.min(y, at[clamp(i, 0, N - 1)]);
      tag.style.transform = `translate(${x.toFixed(1)}px,${(y - 52).toFixed(1)}px)`;
    },
  };
  $('.tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-show]');
    if (!b || b.dataset.show === tab) return;
    buzz(6);
    all.progress.show(b.dataset.show);
  });

  /* six weeks go by: the silk unrolls, its hem follows the weight */
  all.later = {
    cloths: [c],
    open: true,
    line: true,
    enter() {
      pretend();
      tab = 'kg';
      u = 0;
      hem(true);
      $('.tabs').hidden = goal.hidden = tag.hidden = true;
      const s = Math.min(W * 0.34, H * 0.155),
        y = Math.max(78, H * 0.095) + s * 0.74,
        say = (v) => c.set([
          { t: one(v), x: TITLE - 2, y, size: s, max: W - 2 * TITLE - 62, tone: 1 },
          { t: 'kg', x: TITLE + 8 + c.mask.fit({ t: one(v), size: s, max: W - 2 * TITLE - 62 }).wide, y, size: s * 0.38, tone: 1 },
          { t: 'Six weeks later', x: TITLE, y: y + W * 0.105, size: W * 0.078, fine: true, tone: 1 },
        ], { quick: true });
      say(past.trend[0]);
      let week = -1;
      c.right.jump(W + 30);
      tween('weeks', still.matches ? 0.01 : 3.2, (x) => {
        u = x;
        c.right.jump(lerp(40, W + 30, x));
        say(near(past.trend, x));
        if (Math.floor(x * 6) !== week) buzz(5);
        week = Math.floor(x * 6);
      }, { delay: still.matches ? 0 : 0.85, curve: ease.inOut, end: () => after('go', still.matches ? 1.2 : 0.6, () => scenes.name === 'later' && scenes.go('today')) });
      if (!still.matches) c.right.jump(40);
      mark.x.jump(18);
      mark.y.jump(at[0]);
    },
    leave() {
      stop('weeks');
    },
    size() {
      hem(true);
    },
    tick() {
      const x = clamp(c.right.v - 9, 18, W - 18); // the tassel hangs at the corner
      mark.x.jump(x);
      mark.y.jump(at[Math.round((x / W) * (N - 1))]);
      mark.a.vel -= 0.012;
    },
  };
}

/* ---------- hands ---------- */
const scenes = new Scenes(all, walk);
let pull = 0,
  playing = false;
const HITS = 'input,label,[role="slider"],#nav,#plus,#back,.go,.one,.undo,.tabs,.word';
const spot = (e) => {
  const b = stage.getBoundingClientRect(),
    k = b.width / stage.offsetWidth || 1;
  return [(e.clientX - b.left) / k, (e.clientY - b.top) / k];
};
// the silk gives way under a finger, wherever it is
stage.addEventListener('pointerdown', (e) => {
  const [x, y] = spot(e);
  if (y > borderTop() - TOOTH || e.target.closest('#plus')) return;
  touch.x.jump(x);
  touch.y.jump(y);
  touch.s.to = -26;
}, true);
stage.addEventListener('pointermove', (e) => {
  if (touch.s.to) [touch.x.to, touch.y.to] = spot(e);
}, true);
for (const k of ['pointerup', 'pointercancel']) stage.addEventListener(k, () => (touch.s.to = 0), true);
drag(stage, {
  start: (e, x, y) => {
    if (e.target.closest(HITS)) return false;
    pull = 0;
    playing = !scenes.moving && !!scenes.now?.down?.(x, y);
  },
  move: (dx, dy, x, y) => {
    if (playing) return scenes.now.move(dx, dy, x, y);
    pull += dx;
  },
  end: (vx) => {
    if (playing) return void (playing = false);
    const go = Math.abs(pull) > W * 0.2 || (Math.abs(vx) > 420 && Math.abs(pull) > 24) ? -Math.sign(pull) : 0,
      s = scenes.now;
    if (!go || scenes.moving) return;
    if (scenes.name === 'meals' && s.busy) return void (buzz(6), s.swipe(go));
    if (!MAIN.includes(scenes.name) || s.busy) return;
    buzz(6);
    const n = MAIN[MAIN.indexOf(scenes.name) + go];
    if (n) scenes.go(n, { swipe: go });
    else scenes.now.cloths[0].gain.vel += 4;
  },
  tap: (x, y, e) => !e.target.closest('button') && scenes.now?.tap?.(x, y),
});
goButton.onclick = () => {
  if (scenes.moving) return;
  buzz(10);
  const s = scenes.now;
  if (s.press) return s.press();
  if (scenes.name === 'target') pretend();
  scenes.next();
};
back.onclick = () => (buzz(6), typeof scenes.now.back === 'function' ? scenes.now.back() : scenes.back());
nav.addEventListener('click', (e) => {
  const go = e.target.closest('[data-go]')?.dataset.go;
  if (!go) return;
  buzz(8);
  scenes.go(go);
});
plus.onclick = () => (buzz(10), scenes.go('add'));

/* ---------- every picture ---------- */
const sharp = new Sharpness([0.75, 1, 1.25, 1.5, 2], 3, () => measure());
function measure() {
  W = stage.clientWidth || 390;
  H = stage.clientHeight || 844;
  loom.size(W, H, Clock.manual ? devicePixelRatio : Math.min(devicePixelRatio || 1, 2, sharp.scale));
  stage.style.setProperty('--w', `${W}px`);
  if (!scenes.name) return;
  scenes.now?.size?.(true);
  stitch(true);
}
everyFrame((t, dt) => {
  for (const b of [border, ribbon]) for (const k of ['on', 'sink']) b[k].step(dt);
  for (const k of ['r', 'sink']) knob[k].step(dt);
  for (const s of [touch.x, touch.y, touch.s, stitches.x, stitches.w]) s.step(dt);
  strings.tick(dt);
  const s = scenes.now;
  if (!s) return;
  for (const c of s.cloths) c.tick(dt);
  s.tick?.(dt, t);
  const x = mark.x.v;
  for (const k of ['x', 'y', 'a']) mark[k].step(dt);
  mark.a.vel += clamp((mark.x.v - x) * 0.035, -0.4, 0.4);
});
const GOLD = { line: rgb('#9C1C48'), a: rgb('#F2608F'), b: rgb('#A80F49') };
onDraw(() => {
  const s = scenes.now;
  if (!s) return;
  const [sx, sy] = shift(),
    n = border.on.v,
    top = over(n),
    k = ribbon.on.v,
    rib = ribbonAt(k);
  $('#edge').style.transform = `translate3d(0,${(top - borderTop() + border.sink.v * 3).toFixed(1)}px,0)`;
  begin.style.transform = `translate3d(0,${(rib + ribbon.high - H + ribbon.sink.v * 3).toFixed(1)}px,0)`;
  $('#stitch').style.cssText = `transform:translateX(${stitches.x.v.toFixed(1)}px);width:${stitches.w.v.toFixed(1)}px`;
  s.lines?.();
  if (s.line) {
    $('#line').style.translate = `${sx.toFixed(1)}px ${sy.toFixed(1)}px`;
    s.drawLine?.();
    $('#tassel').style.transform = `translate(${mark.x.v.toFixed(1)}px,${(mark.y.v - 3).toFixed(1)}px) rotate(${mark.a.v.toFixed(3)}rad)`;
  }
  const own = s.on ? $(s.on) : scenes.el(scenes.live);
  if (own) own.style.transform = sx || sy ? `translate3d(${sx.toFixed(1)}px,${sy.toFixed(1)}px,0)` : '';
  if (!loom.ok) return;
  loom.gl.into(null);
  picture();
  if (k > 0.02) loom.gold([rib + ribbon.sink.v * 3, rib + ribbon.high + ribbon.sink.v * 3, 1, 0], [0, 0, 0, 0], { ...GOLD, sink: ribbon.sink.v });
  if (n > 0.01 || knob.r.v > 1) loom.gold([top + border.sink.v * 3, H + 40, 0, 0], [W / 2, top + 10, Math.max(0, knob.r.v), knob.sink.v], { ...GOLD, sink: border.sink.v });
});
addEventListener('resize', measure);

document.fonts.load('800 60px Eczar', 'Cals 0123').finally(() => {
  measure();
  const at = location.hash.match(/#(?:manual,)?(\w+)$/)?.[1];
  scenes.go(at && all[at] ? at : 'launch');
  startClock();
});
