// One ticker and one spring for everything that moves here: stiffness 120, damping 20.
export const still = matchMedia('(prefers-reduced-motion: reduce)');
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a, b, t) => a + (b - a) * t;
/** Leaves fast, lands softly. In CSS it is --ease. */
export const EASE = 'cubic-bezier(.16, 1, .3, 1)';
export const out = (t) => 1 - Math.pow(1 - clamp(t), 4);

const jobs = new Set();
let raf = 0, last = 0;
function loop(t) {
  const dt = clamp((t - last) / 1000, 0.001, 0.05);
  last = t;
  for (const f of [...jobs]) if (f(dt) === false) jobs.delete(f);
  raf = jobs.size ? requestAnimationFrame(loop) : 0;
}
/** Runs `f` on every frame until it returns false. */
export function tick(f) {
  jobs.add(f);
  if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); }
  return () => jobs.delete(f);
}

export class Spring {
  constructor(x, paint, { k = 120, c = 20, eps = 0.001 } = {}) { Object.assign(this, { x, goal: x, v: 0, paint, k, c, eps, stop: null }); }
  hold() { this.stop?.(); this.stop = null; this.v = 0; return this; }
  set(x) { this.hold(); this.x = this.goal = x; this.paint(x); return this; }
  to(goal, v) {
    this.goal = goal;
    if (v !== undefined) this.v = v;
    if (still.matches) return this.set(goal);
    this.stop ??= tick((dt) => {
      const n = Math.ceil(dt / 0.008), h = dt / n;
      for (let i = 0; i < n; i++) { this.v += (this.k * (this.goal - this.x) - this.c * this.v) * h; this.x += this.v * h; }
      const done = Math.abs(this.goal - this.x) < this.eps && Math.abs(this.v) < this.eps * 10;
      if (done) { this.x = this.goal; this.v = 0; this.stop = null; }
      this.paint(this.x);
      return !done;
    });
    return this;
  }
}
export const buzz = (ms = 5) => { try { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms); } catch {} };
