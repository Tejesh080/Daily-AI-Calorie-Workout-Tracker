// <precision-gauge>: one line in three shapes. It arrives as the straight ruler of the step before, curls up into a ring
// while the number counts, and opens out into a list of what the number is made of. It is the same line all the way: its
// parts keep their share of the whole in every shape.
import { Spring, clamp, mix, out, still, tick } from './motion.js';
import './odometer.js';

const TAU = Math.PI * 2, W = 334, H = 336, R = 128;
/** A line by its middle: where that is, which way it runs there, how long it is and how far it turns from end to end. */
const RULER = [W / 2, 318, Math.PI, 330, 0.05], RING = [W / 2, 168 + R, Math.PI, TAU * R, TAU], OPEN = [76, 178, Math.PI / 2, 300, 1.4];
const ROWS = [116, 181, 246, 311], LEFT = 112;

class PrecisionGauge extends HTMLElement {
  connectedCallback() {
    if (this.svg) return;
    this.innerHTML = `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs><linearGradient id="pg-glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".075"/><stop offset=".55" stop-color="#fff" stop-opacity=".018"/><stop offset="1" stop-color="#fff" stop-opacity=".035"/></linearGradient></defs>
      <path class="plate"/><path class="tk"/><path class="tk on"/><path class="base"/><path class="seg p"/><path class="seg c"/><path class="seg f"/><path class="salt"/><circle class="tip" r="2.4"/>
      ${['p', 'c', 'f', 's'].map((k) => `<path class="lead ${k}" pathLength="1"/><circle class="halo ${k}" r="6"/><circle class="node ${k}" r="2.4"/>`).join('')}</svg>
      <div class="pg-num"><odo-meter value="0"></odo-meter><span>kcal a day</span></div>
      <dl class="pg-rows">${[['p', 'Protein'], ['c', 'Carbs'], ['f', 'Fat'], ['s', 'Sodium']].map(([k, n], i) => `<div class="${k}" style="top:${(ROWS[i] / H) * 100}%;left:${(LEFT / W) * 100}%"><dt>${n}</dt><dd><b></b><i></i></dd></div>`).join('')}</dl>`;
    this.svg = this.firstElementChild; this.odo = this.querySelector('odo-meter'); this.unit = this.querySelector('.pg-num>span');
    new ResizeObserver(() => { this.k = this.clientWidth / W; if (this.k) this.draw(); }).observe(this);
    const q = (s) => this.svg.querySelector(s);
    this.el = { plate: q('.plate'), tk: q('.tk'), on: q('.tk.on'), base: q('.base'), segs: ['p', 'c', 'f'].map((k) => q(`.seg.${k}`)), salt: q('.salt'), tip: q('.tip'), lead: ['p', 'c', 'f', 's'].map((k) => [q(`.lead.${k}`), q(`.node.${k}`), q(`.halo.${k}`)]) };
    this.curl = new Spring(0, () => this.draw(), { k: 46, c: 12.6 });
    this.open = new Spring(0, () => this.draw(), { k: 70, c: 16.5 });
    this.split = new Spring(0, () => this.draw(), { k: 60, c: 15.5 });
    this.fill = 0; this.shares = [0.23, 0.52, 0.25];
  }
  /** What it shows: { kcal, p, c, f } in kcal and grams. */
  set data(d) {
    this.d = d;
    const e = [d.p * 4, d.c * 4, d.f * 9], sum = e[0] + e[1] + e[2], pc = e.map((x) => Math.round((x / sum) * 100));
    pc[1] = 100 - pc[0] - pc[2];
    this.shares = e.map((x) => x / sum);
    [[`${d.p} g`, `${pc[0]}%`], [`${d.c} g`, `${pc[1]}%`], [`${d.f} g`, `${pc[2]}%`], ['under 2,000 mg', '']].forEach((t, i) => { const dd = this.querySelectorAll('dd')[i]; dd.children[0].textContent = t[0]; dd.children[1].textContent = t[1]; });
  }
  /** The entrance. */
  play() {
    this.stop?.(); this.open.set(0); this.classList.remove('open');
    this.odo.fit(this.d.kcal);
    if (still.matches) { this.fill = 1; this.curl.set(1); this.split.set(1); this.odo.set(this.d.kcal); return; }
    this.curl.set(0); this.split.set(0); this.fill = 0; this.odo.spring.set(0);
    let t = -0.25;
    this.curl.v = 0;
    this.stop = tick((dt) => {
      const was = t; t += dt;
      if (was < 0 && t >= 0) this.curl.to(1);
      const p = out((t - 0.18) / 1.5);
      this.fill = p; this.odo.show(this.d.kcal * p); this.draw();
      if (p < 1) return true;
      this.odo.set(this.d.kcal); this.split.to(1);
      return false;
    });
  }
  toggle(on = !this.classList.contains('open')) {
    if (this.fill < 1) { this.stop?.(); this.fill = 1; this.curl.to(1); this.odo.set(this.d.kcal); this.split.to(1); }
    this.classList.toggle('open', on); this.open.to(on ? 1 : 0); return on;
  }
  draw() {
    if (!this.el) return;
    const m = this.curl.x, o = clamp(this.open.x, -0.03, 1.03), cut = 1 - (1 - clamp(o)) ** 3;
    // Curling up, the line stays as wide as its glass; opening out, it first draws in its ends and then swings round.
    const turn = Math.max(0.05, TAU * m), wide = mix(318, R * 2, clamp(m)), bent = wide / (turn < Math.PI ? 2 * Math.sin(turn / 2) : 2);
    const [mx, my, phi] = [0, 1, 2].map((i) => mix(mix(RULER[i], RING[i], m), OPEN[i], o)), sweep = Math.min(mix(turn, OPEN[4], cut), TAU - 1e-3), r = mix(bent, OPEN[3] / OPEN[4], o), T = [Math.cos(phi), Math.sin(phi)], N = [-T[1], T[0]], cx = mx + N[0] * r, cy = my + N[1] * r;
    const at = (u, off = 0) => { const a = (u - 0.5) * sweep, s = Math.sin(a), c = Math.cos(a), q = r + off; return [cx + (T[0] * s - N[0] * c) * q, cy + (T[1] * s - N[1] * c) * q]; };
    const f = (p) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`;
    const arc = (a, b, off = 0) => (b - a < 1e-4 ? '' : `M${f(at(a, off))}A${(r + off).toFixed(2)} ${(r + off).toFixed(2)} 0 ${(b - a) * sweep > Math.PI ? 1 : 0} 1 ${f(at(b, off))}`);
    const E = this.el, gap = this.split.x * mix(0.006, 0.012, o);
    // The ticks round the outside; those the count has passed are lit.
    let dim = '', lit = '';
    for (let i = 0; i <= 120; i++) { const u = i / 120; if (i === 120 && sweep > TAU - 0.02) break; const big = i % 10 === 0, s = `M${f(at(u, 9))}L${f(at(u, big ? 16 : 12.5))}`; if (u <= this.fill && this.fill > 0) lit += s; else dim += s; }
    E.tk.setAttribute('d', dim); E.on.setAttribute('d', lit);
    E.tk.style.opacity = E.on.style.opacity = 1 - clamp(o * 1.6);
    E.base.setAttribute('d', arc(0, 1));
    // The plate of glass the line is the edge of.
    const inn = -mix(20, 7, clamp(o)); E.plate.setAttribute('d', `${arc(0, 0.9999, inn)}Z`); E.plate.style.opacity = clamp((m - 0.55) / 0.45);
    let u = 0;
    this.shares.forEach((w, i) => { const a = u + (i ? gap : 0) / 2 + (i ? 0 : gap / 2), b = u + w - gap / 2; u += w; E.segs[i].setAttribute('d', arc(a, Math.min(b, Math.max(a, this.fill)))); });
    E.segs.forEach((s) => s.style.setProperty('--own', clamp(this.split.x)));
    E.salt.setAttribute('d', arc(0, clamp(this.split.x), -9)); E.salt.style.opacity = clamp(this.split.x) * 0.9;
    const tip = at(this.fill); E.tip.setAttribute('cx', tip[0]); E.tip.setAttribute('cy', tip[1]); E.tip.style.opacity = this.fill > 0.002 ? 1 - clamp(this.split.x * 1.4) : 0;
    // From the middle of each part a line runs out to its row.
    const ends = []; u = 0;
    for (const w of this.shares) { ends.push(at(u + w / 2)); u += w; }
    ends.push(at(0.997, -9));
    ends.forEach((p, i) => { const [l, n, h] = E.lead[i], q = clamp((o - 0.66 - i * 0.05) / 0.19); l.setAttribute('d', `M${f(p)}L${LEFT - 12} ${ROWS[i]}H${W}`); l.style.strokeDashoffset = 1 - q; for (const c of [n, h]) { c.setAttribute('cx', p[0]); c.setAttribute('cy', p[1]); } n.style.opacity = clamp(q * 4); h.style.opacity = clamp(q * 4) * 0.22; });
    // The number goes to the head of the list, and its unit from below it to beside it.
    const z = this.k || 1;
    this.odo.style.transform = `translate(${mix(0, -7, o) * z}px,${mix(-12, -130, o) * z}px) scale(${mix(1, 0.54, o) * z})`;
    this.unit.style.transform = `translate(${mix(0, 42 * z + 45, o)}px,${mix(38, -123, o) * z}px)`;
    this.unit.style.opacity = Math.abs(1 - 2 * clamp(o)) ** 1.5;
  }
}
customElements.define('precision-gauge', PrecisionGauge);
