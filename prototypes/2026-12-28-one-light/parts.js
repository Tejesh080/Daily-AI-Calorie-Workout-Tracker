// The parts the screens are made of: rolling numbers, the dial, the switch, glowing arcs and the stack of plates.
import { Spring, clamp, mix, calm, tick } from './light.js';

export const fmt = (n) => Math.round(n).toLocaleString('en-IN');
export const buzz = (ms = 6) => { try { navigator.vibrate?.(ms); } catch {} };
export const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const TAU = Math.PI * 2, NS = 'http://www.w3.org/2000/svg';
const svg = (name, at = {}) => { const n = document.createElementNS(NS, name); for (const k in at) n.setAttribute(k, at[k]); return n; };

// ---------- a number that rolls, digit by digit ----------
export function roll(node, value) {
  const text = typeof value === 'number' ? fmt(value) : value;
  if (node.dataset.v === text) return;
  const first = !node.dataset.v;
  node.dataset.v = text;
  if (!node._row) { node.innerHTML = '<span class="sr"></span><span class="odo" aria-hidden="true"></span>'; node._row = node.lastChild; }
  node.firstChild.textContent = text;
  const row = node._row, want = [...text], have = [...row.children];
  // Kept from the right, so that the ones stay the ones when a thousand comes on.
  while (have.length > want.length) have.shift().remove();
  while (have.length < want.length) { const s = el('<span class="dg"><i></i></span>'); row.prepend(s); have.unshift(s); }
  want.forEach((ch, i) => {
    const s = have[i], d = ch >= '0' && ch <= '9';
    if (s.classList.toggle('sep', !d)) { s.firstChild.textContent = ch; s._n = null; s.firstChild.style.transform = ''; return; }
    if (s._n == null) s.firstChild.innerHTML = '0<br>1<br>2<br>3<br>4<br>5<br>6<br>7<br>8<br>9';
    s.firstChild.style.transitionDelay = `${(want.length - 1 - i) * 28}ms`;
    if (s._n == null) { s.firstChild.style.transition = 'none'; s.firstChild.style.transform = `translateY(${first ? 0 : -ch * 10}%)`; void s.offsetWidth; s.firstChild.style.transition = ''; }
    s._n = +ch; s.firstChild.style.transform = `translateY(${-ch * 10}%)`;
  });
}

// ---------- the dial: a ruler of light under a fixed needle ----------
export function dial(node, o) {
  const cv = node.querySelector('canvas'), g = cv.getContext('2d'), num = node.querySelector('.dnum b'), unit = node.querySelector('.dnum small'), bar = node.querySelector('.ruler');
  const GAP = 11;
  let w = 0, h = 0, seen = null, need = 0;
  const show = (v) => (o.show ? o.show(v) : String(Math.round(v)));
  const S = new Spring(o.value, () => paint(), { k: 170, c: 24, eps: 0.002 });
  const needle = new Spring(0, () => paint(), { k: 420, c: 16, eps: 0.02 });
  const snap = (v) => clamp(Math.round(v / o.step) * o.step, o.min, o.max);
  function size() { const b = cv.getBoundingClientRect(), d = Math.min(2.5, devicePixelRatio || 1); if (!b.width) return; w = b.width; h = b.height; cv.width = w * d; cv.height = h * d; g.setTransform(d, 0, 0, d, 0, 0); paint(); }
  function paint() {
    if (!w) return;
    const v = S.x, mid = w / 2, n = Math.ceil(mid / GAP) + 1, c = Math.round(v / o.step);
    g.clearRect(0, 0, w, h);
    for (let i = c - n; i <= c + n; i++) {
      const val = i * o.step;
      if (val < o.min - 1e-6 || val > o.max + 1e-6) continue;
      const x = mid + (val - v) / o.step * GAP, far = Math.abs(x - mid), near = Math.exp(-(far * far) / 900), edge = clamp(1 - Math.pow(far / mid, 2.2));
      const big = i % o.major === 0, half = i % (o.major / 2) === 0, len = (big ? 26 : half ? 18 : 12) + near * 14;
      const lit = o.mark !== undefined && ((val >= Math.min(v, o.mark()) - 1e-6 && val <= Math.max(v, o.mark()) + 1e-6));
      g.strokeStyle = near > 0.05 || lit ? `rgba(${mix(214, 210, near)},${mix(224, 255, near)},${mix(200, 110, near)},${(edge * mix(lit ? 0.85 : big ? 0.62 : 0.34, 1, near)).toFixed(3)})` : `rgba(214,224,200,${(edge * (big ? 0.62 : 0.34)).toFixed(3)})`;
      g.lineWidth = 1.5 + near * 0.7;
      g.beginPath(); g.moveTo(x, 22); g.lineTo(x, 22 + len); g.stroke();
      if (big) { g.fillStyle = `rgba(200,210,186,${(edge * mix(0.85, 0, Math.min(1, near * 1.6))).toFixed(3)})`; g.font = '500 13px Sans, sans-serif'; g.textAlign = 'center'; g.fillText(show(val), x, h - 4); }
    }
    // The needle leans a little with every tick, like a leaf spring.
    const L = needle.x, beam = g.createRadialGradient(0, 0, 0, 0, 0, 30);
    beam.addColorStop(0, 'rgba(200,255,61,.34)'); beam.addColorStop(0.5, 'rgba(200,255,61,.09)'); beam.addColorStop(1, 'rgba(200,255,61,0)');
    g.save(); g.translate(mid, 31); g.scale(2.6, 1); g.fillStyle = beam; g.fillRect(-30, -30, 60, 60); g.restore();
    g.lineCap = 'round'; g.strokeStyle = '#E4FF9C'; g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(mid, 4); g.quadraticCurveTo(mid, 28, mid + L, 50); g.stroke();
    const s = snap(v);
    if (s !== seen) {
      const dir = seen === null ? 0 : Math.sign(s - seen);
      seen = s; num.textContent = show(s); bar.setAttribute('aria-valuenow', s); bar.setAttribute('aria-valuetext', `${show(s)} ${unit?.textContent ?? ''}`);
      if (dir) { if (drag || glide) buzz(4); if (!calm.matches && !need) { need = 1; needle.v += -dir * 95; needle.to(0); need = 0; } }
      o.on?.(s);
    }
  }
  let drag = null, glide = null;
  const touch = () => { if (!node.classList.contains('set')) { node.classList.add('set'); o.touched?.(); } };
  bar.addEventListener('pointerdown', (e) => { glide?.(); glide = null; S.on?.(); S.on = null; S.v = 0; drag = { x: e.clientX, v: S.x, last: e.clientX, t: e.timeStamp, sp: 0 }; bar.setPointerCapture(e.pointerId); node.classList.add('held'); touch(); });
  bar.addEventListener('pointermove', (e) => {
    if (!drag) return;
    let v = drag.v - ((e.clientX - drag.x) / GAP) * o.step;
    if (v < o.min) v = o.min - (1 - 1 / (1 + (o.min - v) / o.step / 6)) * o.step * 5;
    if (v > o.max) v = o.max + (1 - 1 / (1 + (v - o.max) / o.step / 6)) * o.step * 5;
    const dt = Math.max(1, e.timeStamp - drag.t);
    drag.sp = mix(drag.sp, -((e.clientX - drag.last) / GAP) * o.step / dt * 1000, 0.45); drag.last = e.clientX; drag.t = e.timeStamp;
    S.x = S.goal = v; paint();
  });
  const up = (e) => {
    if (!drag) return;
    const sp = e.timeStamp - drag.t > 80 ? 0 : drag.sp, tapped = Math.abs(e.clientX - drag.x) < 4 && e.type === 'pointerup';
    drag = null; node.classList.remove('held');
    if (tapped) { const b = bar.getBoundingClientRect(); return void S.to(snap(S.x + (e.clientX - b.left - b.width / 2) / GAP * o.step)); }
    // It rolls on by its own weight, then settles on a whole step.
    let v = sp;
    if (calm.matches || Math.abs(v) < o.step * 6) return void S.to(snap(S.x), v);
    glide = tick((dt) => { v *= Math.exp(-dt * 3.4); S.x += v * dt; if (S.x <= o.min || S.x >= o.max || Math.abs(v) < o.step * 7) { glide = null; S.to(snap(S.x), v); return false; } paint(); });
  };
  bar.addEventListener('pointerup', up); bar.addEventListener('pointercancel', up);
  bar.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: o.major, PageDown: -o.major }[e.key]; if (!d) return; e.preventDefault(); touch(); S.to(snap(S.goal + d * o.step)); });
  Object.entries({ role: 'slider', tabindex: 0, 'aria-label': o.label, 'aria-valuemin': o.min, 'aria-valuemax': o.max }).forEach(([k, v]) => bar.setAttribute(k, v));
  // A tap on the number opens the keyboard, for who would rather type it.
  node.querySelector('.dnum').addEventListener('click', () => {
    if (node.classList.contains('shut')) return;
    const b = num, i = el(`<input inputmode="decimal" aria-label="${o.label}" value="${show(snap(S.x))}">`);
    if (b.hidden) return;
    b.hidden = true; b.after(i); i.focus(); i.select();
    const done = () => { if (!i.isConnected) return; const v = o.read ? o.read(i.value) : parseFloat(i.value); i.remove(); b.hidden = false; if (v) { touch(); S.to(snap(v)); } };
    i.addEventListener('blur', done); i.addEventListener('keydown', (e) => e.key === 'Enter' && done());
  });
  new ResizeObserver(size).observe(cv);
  return { get value() { return snap(S.goal); }, to: (v) => S.to(snap(v)), set: (v) => { seen = null; S.set(snap(v)); }, again: () => { seen = null; paint(); }, size };
}
export const dialHtml = (label, unit, units) => `<div class="dhead"><span class="dlabel">${label}</span>${units ? `<span class="units" role="group" aria-label="Unit for ${label.toLowerCase()}">${units.map((u, i) => `<button type="button" data-u="${i}" aria-pressed="${!i}">${u}</button>`).join('')}</span>` : ''}<button type="button" class="dnum" aria-label="Type ${label.toLowerCase()}"><b></b><small>${unit}</small></button></div><div class="dbody"><div><div class="ruler"><canvas></canvas></div></div></div>`;

// ---------- a switch with a pill of frosted glass that slides and stretches ----------
export function seg(node, pick, on) {
  const pill = el('<i class="pillow" aria-hidden="true"></i>'), all = [...node.querySelectorAll('button')];
  node.prepend(pill);
  let L = 0, R = 0;
  const paint = () => { pill.style.transform = `translateX(${L}px)`; pill.style.width = `${Math.max(0, R - L)}px`; };
  // The front edge leads and the back edge follows: that is what makes it stretch.
  const l = new Spring(0, (x) => { L = x; paint(); }, { eps: 0.1 }), r = new Spring(0, (x) => { R = x; paint(); }, { eps: 0.1 });
  const go = (i, still) => {
    all.forEach((b, j) => b.setAttribute('aria-pressed', i === j));
    node.classList.toggle('open', i < 0);
    if (i < 0) return;
    const b = all[i], a = b.offsetLeft, z = a + b.offsetWidth, right = a > l.goal;
    if (still || !b.offsetWidth) { l.set(a); r.set(z); return; }
    Object.assign(l, right ? { k: 140, c: 20 } : { k: 330, c: 28 }); Object.assign(r, right ? { k: 330, c: 28 } : { k: 140, c: 20 });
    l.to(a); r.to(z);
  };
  all.forEach((b, i) => b.addEventListener('click', () => { const first = pick < 0; pick = i; buzz(); go(i, first); on?.(i, b.dataset.v); }));
  new ResizeObserver(() => go(pick, true)).observe(node);
  return { get pick() { return pick; }, set: (i) => { pick = i; go(i, true); } };
}

// ---------- a hairline arc with a soft bloom ----------
export function glowArc(node, c, size = 64, wide = 3) {
  const r = size / 2 - 6, len = TAU * r, at = { cx: size / 2, cy: size / 2, r, fill: 'none', transform: `rotate(-90 ${size / 2} ${size / 2})` };
  const s = svg('svg', { viewBox: `0 0 ${size} ${size}`, width: size, height: size, 'aria-hidden': 'true' });
  const part = (k, x) => { const n = svg('circle', { ...at, ...x }); n.setAttribute('class', k); s.append(n); return n; };
  part('atrack', { 'stroke-width': wide + 3 });
  const lit = [[wide + 9, 0.07], [wide + 4, 0.16], [wide, 1]].map(([w, o]) => part('alit', { 'stroke-width': w, stroke: c, 'stroke-opacity': o, 'stroke-linecap': 'round', 'stroke-dasharray': `0 ${len}` }));
  const tip = svg('circle', { r: wide * 0.62, fill: '#FBFFF0' }); s.append(tip); node.append(s);
  const sp = new Spring(0, (x) => {
    const k = clamp(x, 0, 1) * len, a = clamp(x, 0, 1) * TAU - Math.PI / 2;
    lit.forEach((n) => { n.setAttribute('stroke-dasharray', `${k} ${len}`); n.style.visibility = k > 0.3 ? '' : 'hidden'; });
    tip.setAttribute('cx', size / 2 + r * Math.cos(a)); tip.setAttribute('cy', size / 2 + r * Math.sin(a)); tip.style.visibility = k > 0.3 ? '' : 'hidden';
  }, { k: 60, c: 14 });
  sp.set(0);
  return sp;
}

/**
 * The stack of plates. Seen from above it is a ring: every plate carries its own part of the circle. Tilted, the plates
 * come apart on their spindle. Everything is worked out from the one angle, so nothing is swapped on the way.
 */
export class Stack {
  constructor(node, { size = 330, height = 330, R = 118, layers, onPick, ticks = 100 }) {
    Object.assign(this, { node, R, W: size, H: height, layers: layers.map((l) => ({ ...l })), tilt: 0, spin: 0, cx: 0, lean: 0.46, pick: -1, ticksN: ticks, show: 1 });
    const s = (this.svg = svg('svg', { class: 'stack', 'aria-hidden': 'true', overflow: 'visible' }));
    s.innerHTML = `<defs>${layers.map((l, i) => `<linearGradient id="${node.id}p${i}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${l.c}" stop-opacity=".34"/><stop offset=".45" stop-color="${l.c}" stop-opacity=".10"/><stop offset="1" stop-color="${l.c}" stop-opacity=".22"/></linearGradient><linearGradient id="${node.id}s${i}" x1="0" x2="1"><stop stop-color="${l.c}" stop-opacity=".50"/><stop offset=".3" stop-color="${l.c}" stop-opacity=".14"/><stop offset=".78" stop-color="${l.c}" stop-opacity=".10"/><stop offset="1" stop-color="${l.c}" stop-opacity=".42"/></linearGradient>`).join('')}<linearGradient id="${node.id}rod" x1="0" x2="1"><stop stop-color="#1c211b"/><stop offset=".35" stop-color="#cfd8c0"/><stop offset=".55" stop-color="#6d7665"/><stop offset="1" stop-color="#171b16"/></linearGradient><linearGradient id="${node.id}base" x1="0" x2="1" y2="1"><stop stop-color="#2b312a"/><stop offset=".5" stop-color="#151914"/><stop offset="1" stop-color="#0c0f0c"/></linearGradient></defs>`;
    node.prepend(s);
    const P = (parent, k, at = {}) => { const n = svg('path', at); n.setAttribute('class', k); parent.append(n); return n; };
    const base = svg('g', { class: 'sbase' }); s.append(base);
    this.base = { g: base, foot: P(base, 'foot'), side: P(base, 'side', { fill: `url(#${node.id}base)` }), top: P(base, 'top', { fill: `url(#${node.id}base)` }), rim: P(base, 'rim'), tk: P(base, 'tk'), screw: P(base, 'screw') };
    // Drawn from the lowest plate up, so that the one on top covers the ones below it.
    this.plates = layers.map((l, i) => [l, i]).reverse().map(([l, i]) => {
      const rod = P(s, 'rod', { fill: `url(#${node.id}rod)` }), collar = P(s, 'collar', { fill: `url(#${node.id}rod)` });
      const g = svg('g', { class: 'plate3', style: `--c:${l.c}`, 'data-i': i }); s.append(g);
      const p = { rod, collar, g, side: P(g, 'side', { fill: `url(#${node.id}s${i})` }), low: P(g, 'low'), top: P(g, 'top', { fill: `url(#${node.id}p${i})` }), rim: P(g, 'rim'), well: P(g, 'well'), wellEdge: P(g, 'welledge'), hub: P(g, 'hub'), screw: P(g, 'screw'), tk: P(g, 'tk'), a3: P(g, 'arc w3'), a2: P(g, 'arc w2'), a1: P(g, 'arc w1'), tip: svg('circle', { class: 'tip', r: 2.6 }) };
      g.append(p.tip);
      g.addEventListener('click', () => { if (this.tilt > 0.5 && !this.moved) onPick?.(this.pick === i ? -1 : i); });
      return p;
    }).reverse();
    this.top = P(s, 'ringticks'); this.topOn = P(s, 'ringticks on');
    this.lift = this.layers.map(() => 0);
    this.sl = this.layers.map((l) => new Spring(l.fill, (x) => { l.now = x; this.draw(); }, { k: 60, c: 14 }));
    this.st = this.layers.map((l) => new Spring(l.start, (x) => { l.at = x; this.draw(); }, { k: 60, c: 14 }));
    this.layers.forEach((l) => { l.now = l.fill; l.at = l.start; });
    this.tiltS = new Spring(0, (x) => { this.tilt = x; this.draw(); }, { k: 90, c: 17 });
    this.spinS = new Spring(0, (x) => { this.spin = x; this.draw(); }, { k: 40, c: 11 });
    this.leanS = new Spring(0.46, (x) => { this.lean = x; this.draw(); }, { k: 90, c: 14 });
    this.pickS = this.layers.map((_, i) => new Spring(0, (x) => { this.lift[i] = x; this.draw(); }));
    new ResizeObserver(() => { const b = node.getBoundingClientRect(); if (!b.width) return; this.W = node.clientWidth; this.H = node.clientHeight; s.setAttribute('viewBox', `0 0 ${this.W} ${this.H}`); s.setAttribute('width', this.W); s.setAttribute('height', this.H); this.draw(); }).observe(node);
    let d = null;
    node.addEventListener('pointerdown', (e) => { if (this.tilt < 0.5) return; d = { x: e.clientX, y: e.clientY, s: this.spin, l: this.lean }; this.moved = false; });
    node.addEventListener('pointermove', (e) => {
      if (!d) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (!this.moved && Math.hypot(dx, dy) < 6) return;
      if (!this.moved) { this.moved = true; node.setPointerCapture(e.pointerId); }
      this.spinS.set(d.s - dx * 0.011); this.leanS.set(clamp(d.l + dy * 0.0035, 0.27, 0.86));
    });
    const up = () => { if (!d) return; d = null; this.leanS.to(clamp(this.lean, 0.36, 0.62)); setTimeout(() => (this.moved = false), 0); };
    node.addEventListener('pointerup', up); node.addEventListener('pointercancel', up);
  }
  fill(list, still) { list.forEach((v, i) => { Object.assign(this.layers[i], { share: v.share ?? this.layers[i].share, own: v.own, tip: v.tip }); for (const [s, x] of [[this.sl[i], v.fill], [this.st[i], v.start]]) s[still ? 'set' : 'to'](x); }); }
  open(on, spin) { this.tiltS.to(on ? 1 : 0); this.spinS.to(on ? (spin ?? -0.7) : 0); if (!on) this.choose(-1); }
  choose(i) { this.pick = i; this.pickS.forEach((s, j) => s.to(i < 0 ? 0 : i === j ? 1 : -1)); this.node.dataset.pick = i; }
  draw() {
    if (!this.plates || this.drawing) return;
    this.drawing = true;
    queueMicrotask(() => { this.drawing = false; this.paint(); });
  }
  paint() {
    const { R, W, H, tilt, spin, layers } = this, k = clamp(tilt, 0, 1.08), e = mix(Math.PI / 2, Math.asin(clamp(this.lean)), k), sn = Math.sin(e), cs = Math.cos(e), n = layers.length;
    const gap = mix(0, this.gap ?? 62, k), cx = mix(W / 2, this.side ?? W * 0.335, k), r = mix(R, this.small ?? R * 0.86, k);
    const tall = ((n - 1) * gap + 16) * cs, cy = mix(this.flatY ?? H / 2, (this.midY ?? H / 2) + tall / 2 + 2, k);
    const X = (rr, a) => cx + rr * Math.cos(a), Y = (rr, a, z) => cy + rr * Math.sin(a) * sn - z * cs;
    const ring = (rr, z) => `M${(cx - rr).toFixed(2)} ${(cy - z * cs).toFixed(2)}a${rr.toFixed(2)} ${(rr * sn).toFixed(2)} 0 1 0 ${(2 * rr).toFixed(2)} 0a${rr.toFixed(2)} ${(rr * sn).toFixed(2)} 0 1 0 ${(-2 * rr).toFixed(2)} 0Z`;
    const wall = (rr, z, h) => `M${(cx - rr).toFixed(2)} ${(cy - z * cs).toFixed(2)}v${(-h * cs).toFixed(2)}A${rr.toFixed(2)} ${(rr * sn).toFixed(2)} 0 0 0 ${(cx + rr).toFixed(2)} ${(cy - (z + h) * cs).toFixed(2)}v${(h * cs).toFixed(2)}A${rr.toFixed(2)} ${(rr * sn).toFixed(2)} 0 0 1 ${(cx - rr).toFixed(2)} ${(cy - z * cs).toFixed(2)}Z`;
    const front = (rr, z) => `M${(cx - rr).toFixed(2)} ${(cy - z * cs).toFixed(2)}A${rr.toFixed(2)} ${(rr * sn).toFixed(2)} 0 0 0 ${(cx + rr).toFixed(2)} ${(cy - z * cs).toFixed(2)}`;
    const ticks = (rr, z, count, every, a, b) => { let o = ''; for (let i = 0; i < count; i++) { const t = (i / count) * TAU + spin, q = i % every ? a : b; o += `M${X(rr, t).toFixed(1)} ${Y(rr, t, z).toFixed(1)}L${X(rr - q, t).toFixed(1)} ${Y(rr - q, t, z).toFixed(1)}`; } return o; };
    const arc = (rr, z, a, b) => { if (b - a < 0.002) return ''; b = Math.min(b, a + 0.9995); const p = a * TAU - Math.PI / 2 + spin, q = b * TAU - Math.PI / 2 + spin; return `M${X(rr, p).toFixed(2)} ${Y(rr, p, z).toFixed(2)}A${rr.toFixed(2)} ${(rr * sn).toFixed(2)} 0 ${b - a > 0.5 ? 1 : 0} 1 ${X(rr, q).toFixed(2)} ${Y(rr, q, z).toFixed(2)}`; };
    const dots = (rr, z, m, s) => { let o = ''; for (let i = 0; i < m; i++) { const t = (i / m) * TAU + spin + 0.4, x = X(rr, t), y = Y(rr, t, z); o += `M${(x - s).toFixed(1)} ${y.toFixed(1)}a${s} ${(s * Math.max(sn, 0.3)).toFixed(2)} 0 1 0 ${2 * s} 0a${s} ${(s * Math.max(sn, 0.3)).toFixed(2)} 0 1 0 ${-2 * s} 0`; } return o; };
    const rod = (rr, a, b) => `M${cx - rr} ${(cy - a * cs).toFixed(1)}V${(cy - b * cs).toFixed(1)}A${rr} ${(rr * sn).toFixed(1)} 0 0 1 ${cx + rr} ${(cy - b * cs).toFixed(1)}V${(cy - a * cs).toFixed(1)}A${rr} ${(rr * sn).toFixed(1)} 0 0 1 ${cx - rr} ${(cy - a * cs).toFixed(1)}Z`;
    const b = this.base, bz = -22 * k, br = r * 1.05;
    b.g.style.opacity = clamp(k * 1.6 - 0.4);
    if (k > 0.2) {
      b.foot.setAttribute('d', [0.5, 1.57, 2.64].map((a) => { const x = X(br * 0.82, a), y = Y(br * 0.82, a, bz - 9); return `M${(x - 9).toFixed(1)} ${y.toFixed(1)}v${(7 * cs).toFixed(1)}a9 ${(9 * sn).toFixed(1)} 0 0 0 18 0v${(-7 * cs).toFixed(1)}Z`; }).join(''));
      b.side.setAttribute('d', wall(br, bz - 9, 9)); b.top.setAttribute('d', ring(br, bz)); b.rim.setAttribute('d', ring(br, bz) + front(br, bz - 9)); b.tk.setAttribute('d', ticks(br - 3, bz, 72, 6, 4, 8)); b.screw.setAttribute('d', dots(br * 0.62, bz, 6, 1.5));
    }
    this.spots = [];
    // The plates are painted from the bottom one up; the first layer is the one on top.
    for (let j = 0; j < n; j++) {
      const i = n - 1 - j, l = layers[i], p = this.plates[i], lift = this.lift[i], z = j * gap + (lift > 0 ? lift * 9 : 0) * k, th = (3 + 13 * clamp(l.share)) * k, rr = r * (1 + Math.max(0, lift) * 0.035 * k), track = rr * mix(0.9, 0.85, k), dim = lift < 0 ? 1 + lift * 0.62 : 1;
      const under = j ? (j - 1) * gap + 6 : bz;
      p.rod.setAttribute('d', k > 0.05 ? rod(4, under, z) : ''); p.collar.setAttribute('d', k > 0.05 ? rod(9, z - 5, z) : '');
      p.rod.style.opacity = p.collar.style.opacity = clamp(k * 1.5 - 0.3);
      p.g.style.opacity = dim;
      p.side.setAttribute('d', wall(rr, z, th)); p.low.setAttribute('d', front(rr, z));
      p.top.setAttribute('d', ring(rr, z + th)); p.rim.setAttribute('d', ring(rr, z + th));
      for (const q of [p.side, p.low, p.top, p.rim, p.hub, p.screw, p.tk]) q.style.opacity = clamp(k * 1.35 - 0.2);
      p.well.setAttribute('d', i === n - 1 || k > 0.02 ? ring(track, z + th) : ''); p.wellEdge.setAttribute('d', k > 0.02 ? ring(track + 4.4, z + th) + ring(track - 4.4, z + th) : '');
      if (k > 0.05) { p.hub.setAttribute('d', ring(13, z + th) + ring(rr * 0.4, z + th)); p.screw.setAttribute('d', dots(rr * 0.27, z + th, 4, 1.3)); p.tk.setAttribute('d', ticks(track - 9, z + th, 60, 5, 3, 6.5)); }
      // Flat it is this layer's part of the day; on its own plate it is how far this layer has come to its own target.
      const from = mix(l.at, 0, k), len = l.own === undefined ? l.now : mix(l.now, clamp(l.own), k), d = arc(track, z + th, from, from + len), seen = l.apart ? k : 1;
      for (const a of [p.a1, p.a2, p.a3]) a.style.opacity = seen;
      p.a1.setAttribute('d', d); p.a2.setAttribute('d', d); p.a3.setAttribute('d', d);
      const q = (from + len) * TAU - Math.PI / 2 + spin; p.tip.setAttribute('cx', X(track, q)); p.tip.setAttribute('cy', Y(track, q, z + th)); p.tip.style.opacity = len > 0.004 ? (l.tip ? 1 : k) : 0;
      this.spots[i] = [cx + rr * Math.cos(-0.12), cy - (z + th / 2) * cs - rr * 0.12 * sn];
    }
    // Flat, a scale of fine ticks stands round the ring: bright as far as the day has come.
    const flat = clamp(1 - k * 2.6), sum = layers.filter((l) => !l.apart).reduce((a, l) => Math.max(a, l.at + l.now), 0), m = this.ticksN;
    let dim = '', on = '';
    if (flat > 0) for (let i = 0; i < m; i++) { const t = (i / m) * TAU - Math.PI / 2, q = i % 10 ? 5 : 9, seg = `M${X(r + 3, t).toFixed(1)} ${Y(r + 3, t, 0).toFixed(1)}L${X(r + 3 + q, t).toFixed(1)} ${Y(r + 3 + q, t, 0).toFixed(1)}`; if (i / m < sum - 0.001) on += seg; else dim += seg; }
    this.top.setAttribute('d', dim); this.topOn.setAttribute('d', on); this.top.style.opacity = this.topOn.style.opacity = flat;
    this.after?.(this, k);
  }
}
