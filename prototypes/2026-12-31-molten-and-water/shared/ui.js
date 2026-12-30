'use strict';
/* global $, $$, buzz, clamp, Clock, everyFrame, rect, running, Scrub, shrink, still, tween, Words */
/* eslint-disable @typescript-eslint/no-unused-vars -- plain scripts on one page: the next one uses these names */
// The controls of both prototypes. One rule for all of them: glass lies on what is chosen, and the metal button does it.

/** Makes one element out of a piece of HTML. */
const make = (html) => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** A number whose digits change one by one: the old one leaves upwards or downwards, the new one follows it. */
class Digits {
  constructor(el, { dur = 0.7, gap = 0.045, from = 100 } = {}) {
    Object.assign(this, { el, dur, gap, from, text: '', cells: [] });
    el.classList.add('digits');
  }
  set(text, quick) {
    text = String(text);
    if (text === this.text) return;
    const old = this.text,
      up = parseFloat(text.replace(/[^\d.]/g, '')) >= parseFloat(old.replace(/[^\d.]/g, '') || 0) ? 1 : -1;
    this.text = text;
    this.el.setAttribute('aria-label', text);
    this.el.setAttribute('role', 'text');
    if (text.length !== old.length) {
      this.el.replaceChildren(...[...text].map((c) => make(`<span class="dg${/\d/.test(c) ? '' : ' dp'}" aria-hidden="true"><span>${c}</span></span>`)));
      this.cells = [...this.el.children];
      if (quick || still.matches || !old) return;
    }
    let k = 0;
    [...text].forEach((c, i) => {
      const cell = this.cells[i],
        was = cell.firstElementChild;
      if (text.length === old.length && old[i] === c) return;
      if (quick || still.matches) return void cell.replaceChildren(make(`<span>${c}</span>`));
      const now = make(`<span>${c}</span>`);
      if (text.length === old.length) cell.replaceChildren(was, now);
      else cell.replaceChildren(now);
      now.style.position = text.length === old.length ? 'absolute' : '';
      const key = `${this.id ?? (this.id = Math.random())}:${i}`;
      const put = (x) => {
        now.style.transform = `translate3d(0,${((1 - x) * this.from * up).toFixed(1)}%,0)`;
        if (was !== now && was.isConnected) was.style.transform = `translate3d(0,${(-x * this.from * up).toFixed(1)}%,0)`;
      };
      put(0);
      tween(key, this.dur, put, {
        delay: k++ * this.gap,
        end: () => {
          now.style.cssText = '';
          cell.replaceChildren(now);
        },
      });
    });
  }
}

/** The keyboard of a phone takes half the window. The screen behind it keeps its size and stays where it is. */
{
  const stage = $('#stage');
  addEventListener('focusin', (e) => {
    if (e.target.tagName === 'INPUT') stage.style.height = `${stage.offsetHeight}px`;
  });
  addEventListener('focusout', (e) => {
    if (e.target.tagName === 'INPUT')
      setTimeout(() => {
        stage.style.height = '';
        dispatchEvent(new Event('resize'));
        scrollTo(0, 0);
      }, 80);
  });
}


/** Where on the stage an event happened. */
const spot = (e) => {
  const b = rect($('#stage'));
  return [e.clientX / shrink - b.left, e.clientY / shrink - b.top];
};
const middleOf = (el) => {
  const a = rect($('#stage')),
    b = rect(el);
  return [b.left - a.left + b.width / 2, b.top - a.top + b.height / 2];
};

/* ---------- choosing ----------
 * A group of buttons of which one can be chosen. The glass flies to it; somebody who keeps the finger down can also
 * push the glass along. Without a graphics chip the style sheet shows the choice. */
class Choice {
  constructor(el, { lens, pad = 3, wide, role = 'radio', onPick, slide = true, inset } = {}) {
    Object.assign(this, { el, lens, pad, role, onPick, slide, inset, i: -1, ink: new Words(el) });
    this.ink.wide = wide;
    el.setAttribute('role', role === 'tab' ? 'tablist' : 'radiogroup');
    this.read();
    let from = null;
    el.addEventListener('pointerdown', (e) => {
      const i = this.items.indexOf(e.target.closest(`[role="${this.role}"]`));
      if (i < 0 || e.button) return;
      from = { id: e.pointerId, at: spot(e), i, far: 0, held: i === this.i };
      this.at = from.at;
      if (this.live && from.held) this.lens.lift.to = 1;
    });
    addEventListener('pointermove', (e) => {
      if (!from || e.pointerId !== from.id) return;
      const at = spot(e);
      from.far = Math.max(from.far, Math.hypot(at[0] - from.at[0], at[1] - from.at[1]));
      if (!from.held || !this.slide || !this.live || from.far < 7) return;
      // the finger pushes the glass; whatever it covers most is what will be chosen
      const all = this.items.map(middleOf),
        across = Math.abs(all[0][0] - all[all.length - 1][0]) > Math.abs(all[0][1] - all[all.length - 1][1]),
        k = across ? 0 : 1,
        v = clamp(at[k], all[0][k], all[all.length - 1][k]),
        p = this.lens.parts[0];
      from.over = all.reduce((best, m, j) => (Math.abs(m[k] - v) < Math.abs(all[best][k] - v) ? j : best), 0);
      p[across ? 'x' : 'y'].to = v;
      from.moved = true;
    });
    const end = (e) => {
      if (!from || e.pointerId !== from.id) return;
      const f = from;
      from = null;
      if (this.lens) this.lens.lift.to = 0;
      if (!f.moved) return;
      this.skip = Clock.t;
      if (f.over === this.i) return this.rest();
      this.pick(f.over);
    };
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
    el.addEventListener('click', (e) => {
      const i = this.items.indexOf(e.target.closest(`[role="${this.role}"]`));
      if (i < 0 || (this.skip !== undefined && Clock.t - this.skip < 0.1)) return;
      this.pick(i, e.detail ? spot(e) : null);
    });
    el.addEventListener('keydown', (e) => {
      const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
      if (!d) return;
      e.preventDefault();
      this.pick((this.i + d + this.items.length) % this.items.length);
      this.items[this.i].focus();
    });
  }
  /** The buttons, again: after a list was filled anew. */
  read() {
    this.items = $$(`[role="${this.role}"]`, this.el);
    this.ink.dirty = true;
    this.mark();
  }
  mark() {
    this.ink.dirty = true;
    this.items.forEach((b, j) => {
      b.setAttribute(this.role === 'tab' ? 'aria-selected' : 'aria-checked', String(j === this.i));
      b.tabIndex = j === Math.max(0, this.i) ? 0 : -1;
    });
  }
  pick(i, at = null, quiet) {
    const first = this.i < 0,
      same = i === this.i;
    this.i = i;
    this.mark();
    if (this.live && !same) {
      // the first piece of glass falls on the answer where it was touched, and spreads
      if (first && this.lens && this.lens.on.v < 0.5) {
        const [x, y] = at || middleOf(this.items[i]);
        this.lens.put(x, y, 7, 7, 7, true);
        this.lens.on.jump(1);
      }
      this.rest();
      if (!quiet) buzz(8);
    }
    if (!quiet) this.onPick?.(i, at || middleOf(this.items[i]), same);
  }
  /** Lays the glass on the chosen one. */
  rest(now) {
    if (!this.live || !this.lens || this.i < 0) return;
    const el = this.items[this.i];
    this.lens.cover(this.inset ? $(this.inset, el) : el, { pad: this.pad, now });
    this.lens.on.to = 1;
  }
  /** This group is on the screen now and has the glass, or gives it back. */
  show(on = true, now) {
    this.live = on;
    if (!on) return;
    if (this.lens) this.lens.ink = this.ink;
    this.ink.dirty = true;
    if (this.i >= 0) this.rest(now);
    else if (this.lens) this.lens.on.to = 0;
  }
}

/* ---------- a number to drag ----------
 * The numbers run past under a thick piece of glass that shows the one in the middle large. */
class Dial {
  constructor(el, { lens, gap = 62, px = 34, big = 104, font, wide, half = [112, 72], say = (v) => String(v), ...opt }) {
    Object.assign(this, { el, lens, gap, big, font, wide, half, say, opt });
    el.classList.add('dial');
    this.row = make('<div class="dial-row" aria-hidden="true"></div>');
    this.eye = make('<i class="dial-eye"></i>');
    this.eye.style.cssText = `width:${half[0] * 2 + 24}px;height:${half[1] * 2 + 24}px`;
    el.append(this.row, this.eye);
    this.cells = Array.from({ length: 7 }, () => this.row.appendChild(make('<span></span>')));
    this.ink = new Words(this.eye, (x, w, h) => this.paint(x, w, h));
    this.scrub = new Scrub(el, {
      ...opt,
      px,
      axis: 'x',
      way: -1,
      onInput: (v, first) => {
        opt.onInput(v, first);
        if (!first && this.live) this.onStep?.(v);
      },
    });
    this.scrub.onHold = (on) => this.live && (this.lens.lift.to = on ? 1 : 0);
  }
  get value() {
    return this.scrub.value;
  }
  paint(x, w, h) {
    const { step } = this.scrub,
      at = this.scrub.x / step,
      near = Math.round(at);
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = this.font.replace('$', `${this.big}px`);
    x.fontStretch = this.wide || 'normal';
    x.letterSpacing = `${-0.045 * this.big}px`;
    for (let k = near - 1; k <= near + 1; k++) {
      const v = k * step;
      if (v < this.scrub.min - 1e-6 || v > this.scrub.max + 1e-6) continue;
      const text = this.say(v),
        m = x.measureText(text),
        fit = Math.min(1, (this.half[0] * 2 - 44) / m.width);
      x.save();
      x.translate(w / 2 + (k - at) * this.gap * 2.15 - 0.022 * this.big, h / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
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
    const { step } = this.scrub,
      at = this.scrub.x / step,
      near = Math.round(at);
    this.cells.forEach((c, j) => {
      const k = near + j - 3,
        v = k * step,
        off = k - at,
        out = v < this.scrub.min - 1e-6 || v > this.scrub.max + 1e-6;
      const text = out ? '' : this.say(v);
      if (c.textContent !== text) {
        c.textContent = text;
        c.dataset.long = text.length;
      }
      // they make room for the glass in the middle
      const x = off * this.gap + Math.sign(off) * smoothTo(Math.abs(off)) * (this.side - this.gap);
      c.style.transform = `translate3d(${x.toFixed(1)}px,0,0)`;
      c.classList.toggle('mid', k === near);
    });
  }
  show(on = true, now) {
    this.live = on;
    if (!on) return;
    this.fresh = true;
    this.side = (this.el.clientWidth / 2 + this.half[0]) / 2; // the next number stands halfway between glass and edge
    const [x, y] = middleOf(this.el);
    this.lens.ink = this.ink;
    this.lens.put(x, y, this.half[0], this.half[1], this.half[1], now);
    this.lens.on.to = 1;
  }
}
const smoothTo = (x) => ((x = clamp(x, 0, 1)), x * x * (3 - 2 * x));

/* ---------- a line ---------- */
/** Every value becomes the middle of the days around it. */
const calm = (list, far = 5) =>
  list.map((_, i) => {
    let v = 0,
      n = 0;
    for (let k = Math.max(0, i - far); k <= Math.min(list.length - 1, i + far); k++) {
      const q = Math.exp(-(((k - i) / far) ** 2) * 2.8);
      v += list[k] * q;
      n += q;
    }
    return v / n;
  });
/** One smooth line through all points. */
const bend = (p) => {
  const f = (v) => v.map((n) => n.toFixed(1)).join(' ');
  let d = `M${f(p[0])}`;
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b, c, e] = [p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(p.length - 1, i + 2)]];
    d += `C${f([b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6])} ${f([c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6])} ${f(c)}`;
  }
  return d;
};
/** Tells what to do on a tap, and again and again while a finger stays down. */
function hold(button, f) {
  let n = 0;
  const key = Symbol('hold');
  const again = () => {
    f();
    n++;
    tween(key, 0, () => {}, { delay: n < 2 ? 0.42 : Math.max(0.045, 0.16 - n * 0.008), end: again });
  };
  button.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    n = 0;
    again();
  });
  for (const k of ['pointerup', 'pointercancel', 'pointerleave']) button.addEventListener(k, () => running.delete(key));
  button.addEventListener('click', (e) => e.detail === 0 && f());
}

/* ---------- screens ---------- */
class Flow {
  /** order: [name, title]…; all[name] may have enter(was, opt), leave(next), tick(dt, t), size(), next. */
  constructor(order, all, change) {
    Object.assign(this, { order: order.map((o) => o[0]), title: Object.fromEntries(order), all, change, name: null, live: null });
    const list = $('#jump');
    for (const [n, title] of order) list.append(make(`<button type="button" data-jump="${n}">${title}</button>`));
    list.addEventListener('click', (e) => {
      const n = e.target.closest('[data-jump]')?.dataset.jump;
      if (n) this.go(n, { jump: true });
    });
    everyFrame((t, dt) => this.live && this.all[this.live].tick?.(dt, t));
  }
  get moving() {
    return this.live !== this.name;
  }
  el(n = this.name) {
    return $(`[data-step="${n}"]`);
  }
  go(name, opt = {}) {
    if (name === this.name || !this.all[name]) return;
    const was = this.name;
    if (!this.moving) this.all[was]?.leave?.(name);
    this.name = name;
    $('#stage').dataset.on = name;
    for (const b of $$('#jump button')) b.toggleAttribute('aria-current', b.dataset.jump === name);
    const to = this.el(name),
      turn = (this.turn = {});
    this.change(this.live, name, opt, () => {
      if (turn !== this.turn) return; // somebody was faster
      for (const s of $$('[data-step]')) s.hidden = s !== to;
      this.live = name;
      this.all[name].enter?.(was, opt);
      if (was) {
        $('#say').textContent = this.title[name];
        const h = $('h1,h2', to);
        if (h && !opt.jump) {
          h.tabIndex = -1;
          h.focus({ preventScroll: true });
        }
      }
    });
  }
  next(opt) {
    this.go(this.order[this.order.indexOf(this.name) + 1], opt);
  }
  back(opt) {
    this.go(this.order[this.order.indexOf(this.name) - 1], opt);
  }
}

/** Lets things come in one after the other, or go. */
function bring(els, { y = 26, gap = 0.05, delay = 0, dur = 0.62 } = {}) {
  els.forEach((el, i) => {
    if (still.matches) return void (el.style.cssText = '');
    const put = (x) => {
      el.style.opacity = x === 1 ? '' : clamp(x * 1.6, 0, 1).toFixed(3);
      el.style.transform = x === 1 ? '' : `translate3d(0,${((1 - x) * y).toFixed(1)}px,0)`;
    };
    put(0);
    tween(el, dur, put, { delay: delay + i * gap });
  });
}
function send(els, { y = -14, dur = 0.17 } = {}) {
  if (still.matches) return;
  for (const el of els)
    tween(el, dur, (x) => {
      el.style.opacity = (1 - x).toFixed(3);
      el.style.transform = `translate3d(0,${(x * y).toFixed(1)}px,0)`;
    }, { curve: (x) => x * x });
}

/** Something at the edge of the screen comes in, or goes. */
function show(el, on, { y = 24 } = {}) {
  if ((el._on ??= !el.hidden) === on) return;
  el._on = on;
  el.hidden = false;
  const from = el._x ?? 0;
  const put = (x) => {
    el._x = x;
    el.style.opacity = x === 1 ? '' : x.toFixed(3);
    el.style.transform = x === 1 ? '' : `translate3d(0,${((1 - x) * y).toFixed(1)}px,0)`;
  };
  put(from);
  tween(el, still.matches ? 0 : on ? 0.55 : 0.2, (k) => put(from + ((on ? 1 : 0) - from) * k), { end: () => (el.hidden = !on) });
}

/** Brushed titanium as a picture for the style sheet: fine lines, all in one direction. */
function brushed(w = 480, h = 128) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d');
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647), seed / 2147483647);
  for (let i = 0; i < 1500; i++) {
    const long = 60 + rnd() * 380,
      at = rnd() * (w + 200) - 200;
    x.fillStyle = rnd() < 0.5 ? `rgba(255,255,255,${(rnd() * 0.1).toFixed(3)})` : `rgba(40,36,30,${(rnd() * 0.06).toFixed(3)})`;
    x.fillRect(at, Math.floor(rnd() * h), long, 1);
  }
  document.documentElement.style.setProperty('--brush', `url(${c.toDataURL()})`);
}
