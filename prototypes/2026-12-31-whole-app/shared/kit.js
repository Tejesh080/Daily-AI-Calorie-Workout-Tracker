'use strict';
/* global $, $$, tween, still, Clock, shrink, rect */
/* eslint-disable @typescript-eslint/no-unused-vars -- plain scripts on one page: the next one uses these names */
// Small tools for the whole-app prototypes: things made of text, digits that roll, dragging, and the typing box.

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

/** Follows one finger (or the mouse): start(e), move(dx, dy, x, y), end(vx, vy, moved). Places are the phone's own pixels. */
function drag(el, { start, move, end, tap }) {
  let id = null,
    x = 0,
    y = 0,
    far = 0,
    v = [0, 0],
    last = 0;
  const at = (e) => {
    const b = rect($('#stage'));
    return [e.clientX / shrink - b.left, e.clientY / shrink - b.top];
  };
  el.addEventListener('pointerdown', (e) => {
    if (id !== null || e.button || start?.(e, ...at(e)) === false) return;
    id = e.pointerId;
    [x, y] = at(e);
    far = 0;
    v = [0, 0];
    last = Clock.t;
    if (!e.target.closest('button,input')) el.setPointerCapture?.(id);
  });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    const [X, Y] = at(e),
      dx = X - x,
      dy = Y - y,
      dt = Math.max(1 / 120, Clock.t - last);
    far += Math.hypot(dx, dy);
    if (far > 8) el.setPointerCapture?.(id);
    v = [v[0] * 0.6 + (dx / dt) * 0.4, v[1] * 0.6 + (dy / dt) * 0.4];
    last = Clock.t;
    [x, y] = [X, Y];
    move?.(dx, dy, X, Y, far);
  });
  const stop = (e) => {
    if (e.pointerId !== id) return;
    id = null;
    if (Clock.t - last > 0.1) v = [0, 0];
    if (far < 8 && e.type === 'pointerup') tap?.(x, y, e);
    end?.(v[0], v[1], far);
  };
  el.addEventListener('pointerup', stop);
  el.addEventListener('pointercancel', stop);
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

/** Shows and hides something with a small move. */
function show(el, on, { y = 12, dur = 0.45, delay = 0 } = {}) {
  if (el._on === on) return;
  el._on = on;
  if (on) el.hidden = false;
  el.style.pointerEvents = on ? '' : 'none';
  const from = +(el.style.opacity || (on ? 0 : 1));
  const put = (x) => {
    const o = on ? from + (1 - from) * x : from * (1 - x);
    el.style.opacity = o.toFixed(3);
    el.style.transform = `translate3d(0,${((1 - o) * y).toFixed(1)}px,0)`;
  };
  if (still.matches) {
    put(1);
    return void (el.hidden = !on);
  }
  put(0);
  tween(el, on ? dur : dur * 0.55, put, { delay, end: () => (el.hidden = !on) });
}

/** A line at the foot of the screen that takes back the last thing for a few seconds. */
function undoLine(el, text, back) {
  el.innerHTML = `<span>${esc(text)}</span><button type="button">Undo</button>`;
  $('button', el).onclick = () => {
    show(el, false);
    back();
  };
  show(el, true);
  tween('undo', 0, () => {}, { delay: 5, end: () => show(el, false) });
}

/* ---------- screens ----------
 * Every prototype has the same screens. How one becomes the next is its own affair: `change` gets both and calls
 * enter() when the new one may appear. */
const ORDER = ['launch', 'welcome', 'you', 'body', 'goal', 'moves', 'food', 'target', 'later', 'today', 'meals', 'add', 'train', 'progress'];
const NAMES = { launch: 'Opening', welcome: 'Welcome', you: 'You', body: 'Height and weight', goal: 'Your goal', moves: 'How you move', food: 'What you eat', target: 'Your target', later: 'Six weeks later', today: 'Today', meals: 'Meals', add: 'Add food', train: 'Train', progress: 'Progress' };
class Scenes {
  constructor(all, change) {
    // `name` is where one is going, `live` what is on the screen until the new one has taken over
    Object.assign(this, { all, change, name: null, live: null, before: null });
    const list = $('#jump');
    for (const n of ORDER) list.append(make(`<button type="button" data-jump="${n}">${n === 'launch' ? 'From the start' : NAMES[n]}</button>`));
    list.addEventListener('click', (e) => {
      const n = e.target.closest('[data-jump]')?.dataset.jump;
      if (n) this.go(n, { jump: true });
    });
  }
  get now() {
    return this.all[this.live];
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
    Object.assign(this, { before: was, name });
    $('#stage').dataset.stepName = name;
    for (const b of $$('#jump button')) b.toggleAttribute('aria-current', b.dataset.jump === name);
    for (const b of $$('#nav [data-go]')) {
      if (b.dataset.go === name) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    }
    const to = this.el(name),
      at = (this.turn = {});
    this.change(this.live, name, opt, () => {
      if (at !== this.turn) return; // somebody was faster
      for (const s of $$('[data-step]')) s.hidden = s !== to;
      this.live = name;
      this.all[name].enter?.(was, opt);
      if (was) $('#say').textContent = NAMES[name];
    });
  }
  next() {
    this.go(ORDER[ORDER.indexOf(this.name) + 1]);
  }
  back() {
    this.go(ORDER[ORDER.indexOf(this.name) - 1]);
  }
}
/** The questions: what each needs before one can go on. */
const QUESTIONS = ['you', 'body', 'goal', 'moves', 'food'];
