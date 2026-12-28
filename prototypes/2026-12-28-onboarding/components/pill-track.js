// <pill-track>: one choice of a few. A recessed track, and one piece of glass that slides to the choice and stretches on the way.
import { Spring, buzz } from './motion.js';

class PillTrack extends HTMLElement {
  setup(name, items, at, onchange) {
    this.setAttribute('role', 'radiogroup'); this.setAttribute('aria-label', name);
    this.innerHTML = `<i class="pill" aria-hidden="true"></i>${items.map((t, i) => `<button type="button" role="radio" data-i="${i}">${t}</button>`).join('')}`;
    this.pill = this.firstChild; this.all = [...this.querySelectorAll('button')];
    const paint = () => { this.pill.style.transform = `translateX(${this.a.x}px)`; this.pill.style.width = `${Math.max(20, this.b.x - this.a.x)}px`; };
    this.a = new Spring(0, () => this.b && paint(), { eps: 0.05 }); this.b = new Spring(0, paint, { eps: 0.05 });
    const pick = (i, tell = true) => {
      const from = this.at, b = this.all[i]; this.at = i;
      this.all.forEach((x, j) => { x.setAttribute('aria-checked', j === i); x.tabIndex = j === i ? 0 : -1; });
      const l = b.offsetLeft, r = l + b.offsetWidth;
      if (from === undefined || !tell) { this.a.set(l); this.b.set(r); return; }
      // The leading edge is quicker than the trailing one, so the glass stretches and closes up again.
      const on = i > from; Object.assign(on ? this.b : this.a, { k: 190, c: 25 }); Object.assign(on ? this.a : this.b, { k: 120, c: 20 });
      this.a.to(l); this.b.to(r);
      if (from !== i) { buzz(5); onchange?.(i); }
    };
    this.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) pick(Number(b.dataset.i)); });
    this.addEventListener('keydown', (e) => { const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!by) return; e.preventDefault(); const i = (this.at + by + this.all.length) % this.all.length; pick(i); this.all[i].focus(); });
    this.at = undefined; pick(at, false);
    new ResizeObserver(() => { if (this.offsetWidth) pick(this.at, false); }).observe(this);
  }
}
customElements.define('pill-track', PillTrack);
