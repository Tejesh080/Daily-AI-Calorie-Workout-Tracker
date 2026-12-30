'use strict';
/* global $, $$, clamp, everyFrame, make, middleOf, rect, Scrub, scene, still, tween, Words */
/* eslint-disable @typescript-eslint/no-unused-vars -- plain scripts on one page: the next one uses these names */
// What only the water has: a measuring tape under a round piece of glass, and things that float.

/** A measuring tape to pull along under a thick piece of glass. In the glass stands the number that counts. */
class Tape {
  /** each: how many steps lie between two numbers, mid: between two longer marks. */
  constructor(el, { lens, px, each, mid, half = [82, 82], big = 88, say = String, ...opt }) {
    Object.assign(this, { el, lens, gap: px, each, mid, half, big, say, opt });
    this.band = el.appendChild(make('<i class="band tile"><canvas></canvas></i>'));
    this.eye = el.appendChild(make('<i class="eye"></i>'));
    this.eye.style.cssText = `width:${half[0] * 2 + 20}px;height:${half[1] * 2 + 20}px`;
    this.canvas = $('canvas', this.band);
    this.ink = new Words(this.eye, (x, w, h) => this.enlarged(x, w, h));
    this.scrub = new Scrub(el, { ...opt, px, axis: 'x', way: -1, onInput: (v, first) => opt.onInput(v, first) });
    this.scrub.onHold = (on) => this.live && (this.lens.lift.to = on ? 1 : 0);
  }
  /** f(place, step) for every mark that can be seen. */
  each2(w, f) {
    const { step, min, max } = this.scrub,
      at = this.scrub.x / step,
      span = w / 2 / this.gap + 1;
    for (let i = Math.ceil(Math.max(min / step, at - span) - 1e-6); i <= Math.min(max / step, at + span) + 1e-6; i++) f(w / 2 + (i - at) * this.gap, i);
  }
  paint() {
    const w = this.el.clientWidth,
      h = this.band.clientHeight,
      d = Math.min(3, Math.max(2, devicePixelRatio)),
      c = this.canvas,
      x = c.getContext('2d');
    if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) Object.assign(c, { width: Math.round(w * d), height: Math.round(h * d) });
    x.setTransform(d, 0, 0, d, 0, 0);
    x.clearRect(0, 0, w, h);
    x.fillStyle = x.strokeStyle = '#0d1f38';
    x.textAlign = 'center';
    x.font = '700 21px "Anek Latin"';
    this.each2(w, (X, i) => {
      const big = i % this.each === 0;
      x.lineWidth = big ? 3.5 : 2.5;
      x.beginPath();
      x.moveTo(X, 0);
      x.lineTo(X, big ? 34 : i % this.mid === 0 ? 24 : 15);
      x.stroke();
      if (big) x.fillText(String(Math.round(i * this.scrub.step * 10) / 10), X, h - 20);
    });
  }
  enlarged(x, w, h) {
    const { step, min, max } = this.scrub,
      high = this.band.clientHeight,
      top = (h - high) / 2,
      at = this.scrub.x / step;
    x.fillStyle = '#f00';
    x.fillRect(0, top, w, high);
    x.fillStyle = x.strokeStyle = '#0f0';
    x.lineWidth = 2.5;
    this.each2(w, (X, i) => {
      x.beginPath();
      x.moveTo(X, top);
      x.lineTo(X, top + (i % this.each === 0 ? 13 : 8));
      x.stroke();
    });
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = `400 ${this.big}px "Rozha One"`;
    x.letterSpacing = `${-0.02 * this.big}px`;
    for (let k = Math.round(at) - 1; k <= Math.round(at) + 1; k++) {
      if (k * step < min - 1e-6 || k * step > max + 1e-6) continue;
      const text = this.say(k * step),
        m = x.measureText(text),
        fit = Math.min(1, (this.half[0] * 2 - 40) / m.width);
      x.save();
      x.translate(w / 2 + (k - at) * this.half[0] * 1.7, h / 2 + 5 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
      x.scale(fit, fit);
      x.globalAlpha = clamp(1.3 - Math.abs(k - at) * 1.35, 0, 1);
      x.fillText(text, 0, 0);
      x.restore();
    }
    x.textAlign = 'start';
    x.globalAlpha = 1;
  }
  tick(dt) {
    this.scrub.tick(dt);
    if (this.was === this.scrub.x && !this.fresh) return;
    this.was = this.scrub.x;
    this.fresh = false;
    this.ink.dirty = true;
    this.paint();
  }
  show(on = true, now) {
    this.live = on;
    if (!on) return;
    this.fresh = true;
    const [x, y] = middleOf(this.el);
    this.lens.ink = this.ink;
    this.lens.put(x, y, ...this.half, this.half[1], now);
    this.lens.on.to = 1;
  }
}

/** Things on the water: a touch pushes them away from it, and the next ones come to rest from there. */
function drift(els, at, out) {
  const all = els.map((el) => [el, middleOf(el)]); // look first, then move
  for (const [el, [x, y]] of all) {
    if (still.matches) {
      el.style.opacity = el.style.transform = '';
      continue;
    }
    const dx = x - at[0],
      dy = y - at[1],
      d = Math.hypot(dx, dy) || 1,
      far = out ? 46 + 40 * (1 - clamp(d / 500, 0, 1)) : -44,
      put = (k) => {
        el.style.opacity = k === 0 ? '' : clamp(out ? 1 - k : 1.5 - k * 1.5, 0, 1).toFixed(3);
        el.style.transform = k === 0 ? '' : `translate3d(${((dx / d) * far * k).toFixed(1)}px,${((dy / d) * far * k).toFixed(1)}px,0) scale(${(1 - 0.05 * k).toFixed(4)})`;
      };
    put(out ? 0 : 1);
    tween(el, out ? 0.2 : 0.72, (v) => put(out ? v : 1 - v), {
      delay: (d / 900) * (out ? 0.06 : 0.22),
      curve: out ? (v) => v * v : (v) => 1 + 2.2 * Math.pow(v - 1, 3) + 1.2 * Math.pow(v - 1, 2),
    });
  }
}

/* ---------- floating ----------
 * Whatever floats throws its shadow on the floor, and what carries no glass is lifted by a wave that runs under it. */
let floating = [];
/** Looks again at what is on the screen. */
function afloat() {
  floating = $$('.tile, #go.on').filter((el) => el.offsetParent !== null);
}
everyFrame((t, dt) => {
  const stage = rect($('#stage')),
    list = [];
  for (const el of floating) {
    if (!el.isConnected) continue;
    const b = rect(el),
      x = b.left - stage.left + b.width / 2,
      y = b.top - stage.top + b.height / 2;
    el._in ??= el.closest('.scroll') || 'open';
    let y0 = Math.max(y - b.height / 2, -40),
      y1 = Math.min(y + b.height / 2, scene.h + 40);
    if (el._in !== 'open') {
      // a list fades out at its ends, and so do the shadows
      const c = rect(el._in);
      y0 = Math.max(y0, c.top - stage.top + 10);
      y1 = Math.min(y1, c.bottom - stage.top - 98);
    }
    if (!b.width || y1 - y0 < 4) continue;
    const o = +(el.style.opacity || 1) * +(el.parentElement.style.opacity || 1) * (el.getAttribute('aria-checked') === 'true' || el.classList.contains('has') ? 0.35 : 1);
    el._r ??= parseFloat(getComputedStyle(el).borderRadius) || 0;
    if (o > 0.02) list.push([x, (y0 + y1) / 2, b.width / 2, (y1 - y0) / 2, el._r, o]);
    if (!el.classList.contains('bob')) continue;
    const [up, lean] = scene.swell(x, y);
    el._up = (el._up || 0) + (clamp(up * -70, -7, 7) - (el._up || 0)) * (1 - Math.exp(-dt * 14));
    el._lean = (el._lean || 0) + (clamp(lean * 50, -1.3, 1.3) - (el._lean || 0)) * (1 - Math.exp(-dt * 14));
    const calm = Math.abs(el._up) < 0.05 && Math.abs(el._lean) < 0.02;
    if (calm && !el._moved) continue;
    el._moved = !calm;
    el.style.translate = calm ? '' : `0 ${el._up.toFixed(2)}px`;
    el.style.rotate = calm ? '' : `${el._lean.toFixed(3)}deg`;
  }
  scene.tiles = list;
});
