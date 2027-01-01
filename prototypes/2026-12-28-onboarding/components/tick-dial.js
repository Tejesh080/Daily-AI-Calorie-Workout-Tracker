// <tick-dial>: a large number over a ruler of hairlines. Drag it, flick it, turn the wheel on it, use the arrow keys, or
// tap the number and type. It rests on whole steps and ticks as it passes them.
import { Spring, buzz, clamp } from './motion.js';

class TickDial extends HTMLElement {
  /** `scale`: { min, max, step, major, mid, gap, text(v), mark(v), read(text), say(v) }, all in the scale's own steps. */
  setup(name, scale, value, onchange) {
    Object.assign(this, { name, onchange });
    this.innerHTML = `<div class="td-head"><span class="td-name">${name}</span><span class="td-side"></span></div>
      <button type="button" class="td-num" aria-label="Type it"><span class="td-v"></span><span class="td-u"></span></button>
      <div class="td-rule" role="slider" tabindex="0" aria-label="${name}"><canvas></canvas><i class="needle"></i></div>`;
    [this.v, this.u, this.rule, this.canvas] = ['.td-v', '.td-u', '.td-rule', 'canvas'].map((q) => this.querySelector(q));
    this.num = this.querySelector('.td-num');
    this.ctx = this.canvas.getContext('2d');
    this.spring = new Spring(value, () => this.paint(), { eps: scale.step / 60 });
    this.use(scale, value);
    this.drag(); this.typing();
    new ResizeObserver(() => { const d = Math.min(3, devicePixelRatio || 1); this.w = this.rule.clientWidth; this.h = this.rule.clientHeight; this.canvas.width = this.w * d; this.canvas.height = this.h * d; this.ctx.setTransform(d, 0, 0, d, 0, 0); this.paint(); }).observe(this.rule);
    document.fonts?.ready.then(() => this.w && this.paint());
  }
  use(scale, value) {
    this.scale = scale; this.spring.eps = scale.step / 60;
    this.rule.setAttribute('aria-valuemin', scale.min); this.rule.setAttribute('aria-valuemax', scale.max);
    this.at = undefined; this.spring.set(value); this.paint();
  }
  get value() { return this.at; }
  snap(x) { const { min, max, step } = this.scale; return clamp(Math.round(x / step) * step, min, max); }
  go(x, v) { const to = this.snap(x); this.spring.to(to, v); }
  paint() {
    const { scale: s, spring } = this, x = clamp(spring.x, s.min, s.max), at = this.snap(x);
    if (at !== this.at) {
      const first = this.at === undefined;
      this.at = at;
      const [n, unit] = s.text(at);
      this.v.textContent = n; this.u.textContent = unit;
      this.rule.setAttribute('aria-valuenow', at); this.rule.setAttribute('aria-valuetext', `${n} ${unit}`);
      if (!first) { if (this.held || Math.abs(spring.v) > s.step * 2) buzz(3); this.onchange?.(at); }
    }
    if (!this.w) return;
    const c = this.ctx, mid = this.w / 2, reach = Math.ceil(mid / s.gap) + 1, here = spring.x / s.step;
    c.clearRect(0, 0, this.w, this.h);
    c.textAlign = 'center'; c.font = '500 11.5px Sans, sans-serif';
    for (let i = Math.floor(here) - reach; i <= here + reach; i++) {
      const val = i * s.step;
      if (val < s.min - 1e-6 || val > s.max + 1e-6) continue;
      const px = Math.round((mid + (i - here) * s.gap) * 2) / 2, near = Math.max(0, 1 - Math.abs(px - mid) / mid), major = i % s.major === 0, half = i % s.mid === 0;
      const tall = major ? 18 : half ? 12 : 7, wake = Math.max(0, 1 - Math.abs(px - mid) / 26);   // the ticks rise a little under the needle
      c.fillStyle = `rgba(243,245,238,${((major ? 0.78 : half ? 0.46 : 0.28) * Math.pow(near, 0.7)).toFixed(3)})`;
      c.fillRect(px - 0.5, 4, 1, tall + wake * 4);
      if (major && Math.abs(px - mid) > 20) { c.fillStyle = `rgba(169,175,163,${Math.min(1, near * 2.2).toFixed(3)})`; c.fillText(s.mark(val), px, 40); }
    }
  }
  drag() {
    let d = null;
    const down = (e) => { if (e.button) return; d = { x: e.clientX, v: this.spring.x, last: e.clientX, t: e.timeStamp, sp: 0 }; this.spring.hold(); this.held = true; this.rule.setPointerCapture(e.pointerId); this.classList.add('held'); };
    const per = () => this.scale.step / this.scale.gap;
    const move = (e) => {
      if (!d) return;
      const s = this.scale; let x = d.v - (e.clientX - d.x) * per();
      if (x < s.min) x = s.min + (x - s.min) * 0.25; if (x > s.max) x = s.max + (x - s.max) * 0.25;
      const dt = Math.max(1, e.timeStamp - d.t);
      if (e.clientX !== d.last) d.sp = d.sp * 0.4 + (-(e.clientX - d.last) / dt) * 600;
      d.last = e.clientX; d.t = e.timeStamp; this.spring.x = x; this.spring.goal = x; this.paint();
    };
    const up = (e) => { if (!d) return; const v = e.timeStamp - d.t > 80 ? 0 : d.sp * per(); d = null; this.held = false; this.classList.remove('held'); this.go(this.spring.x + v * 0.32, v); };
    this.rule.addEventListener('pointerdown', down); this.rule.addEventListener('pointermove', move);
    this.rule.addEventListener('pointerup', up); this.rule.addEventListener('pointercancel', up);
    this.rule.addEventListener('wheel', (e) => { e.preventDefault(); this.roll = (this.roll ?? 0) + (e.deltaX || e.deltaY); const n = Math.trunc(this.roll / 24); if (n) { this.roll -= n * 24; this.go(this.spring.goal + n * this.scale.step); } }, { passive: false });
    this.rule.addEventListener('keydown', (e) => {
      const s = this.scale, by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: s.major, PageDown: -s.major }[e.key];
      if (by) this.go(this.spring.goal + by * s.step); else if (e.key === 'Home') this.go(s.min); else if (e.key === 'End') this.go(s.max); else return;
      e.preventDefault();
    });
  }
  typing() {
    this.num.setAttribute('aria-label', `${this.name}: type it`);
    this.num.addEventListener('click', () => {
      const box = document.createElement('input');
      Object.assign(box, { type: 'text', inputMode: 'decimal', className: 'td-in', value: this.v.textContent, autocomplete: 'off' });
      box.setAttribute('aria-label', this.name);
      this.num.hidden = true; this.num.after(box); box.focus(); box.select();
      let over = false;
      const done = (keep) => { if (over) return; over = true; const n = this.scale.read(box.value); box.remove(); this.num.hidden = false; if (keep && Number.isFinite(n)) this.go(n); };
      box.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); done(true); this.num.focus(); } if (e.key === 'Escape') { done(false); this.num.focus(); } });
      box.addEventListener('blur', () => done(true));
    });
  }
}
customElements.define('tick-dial', TickDial);
