// <odo-meter>: a number on wheels, like a car's. The last wheel turns all the time, and each next one only as the one
// before it passes from 9 to 0.
import { Spring } from './motion.js';

class OdoMeter extends HTMLElement {
  connectedCallback() {
    if (this.spring) return;
    this.setAttribute('role', 'img');
    this.spring = new Spring(0, (v) => this.show(v), { eps: 0.004 });
    this.fit(Number(this.getAttribute('value') ?? 0));
    this.set(Number(this.getAttribute('value') ?? 0));
  }
  /** As many wheels as this number needs. */
  fit(n) {
    const len = Math.max(1, String(Math.round(n)).length);
    this.setAttribute('aria-label', Math.round(n).toLocaleString('en-IN'));
    if (len === this.len) return;
    this.len = len;
    this.innerHTML = Array.from({ length: len }, (_, i) => {
      const p = len - 1 - i;
      return `<span class="wh" aria-hidden="true"><b>${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0].join('<br>')}</b></span>${p && p % 3 === 0 ? '<span class="sep" aria-hidden="true">,</span>' : ''}`;
    }).join('');
    this.wheels = [...this.querySelectorAll('.wh')];
    this.sep = this.querySelector('.sep');
    this.show(this.spring.x);
  }
  show(v) {
    v = Math.max(0, v);
    this.wheels.forEach((w, i) => {
      const p = 10 ** (this.len - 1 - i), turn = p === 1 ? v % 1 : Math.max(0, (v % p) - (p - 1));
      w.firstChild.style.transform = `translateY(${-((Math.floor(v / p) % 10) + turn) * (100 / 11)}%)`;
      w.style.opacity = p === 1 || v >= p - 1 ? 1 : 0;
    });
    if (this.sep) this.sep.style.opacity = v >= 999 ? 1 : 0;
  }
  set(n) { this.fit(n); this.spring.set(n); }
  to(n) { this.fit(n); this.spring.to(n); }
}
customElements.define('odo-meter', OdoMeter);
