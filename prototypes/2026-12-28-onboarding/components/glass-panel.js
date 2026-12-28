// <glass-panel>: smoked glass. With `tilt` it turns up to 4 degrees towards the finger, the mouse or the phone's own
// movement, on a spring, and a sheen slides over it. It never moves by itself.
import { Spring, clamp, still } from './motion.js';

const tilting = new Set();
class GlassPanel extends HTMLElement {
  connectedCallback() {
    if (this.sheen) return;
    this.sheen = document.createElement('i');
    this.sheen.className = 'sheen'; this.sheen.setAttribute('aria-hidden', 'true');
    this.append(this.sheen);
    if (!this.hasAttribute('tilt')) return;
    this.rx = new Spring(0, (v) => this.style.setProperty('--rx', v.toFixed(3)), { eps: 0.004 });
    this.ry = new Spring(0, (v) => this.style.setProperty('--ry', v.toFixed(3)), { eps: 0.004 });
    const at = (e) => {
      const b = this.getBoundingClientRect();
      this.lean(((e.clientX - b.left) / b.width - 0.5) * 2, ((e.clientY - b.top) / b.height - 0.5) * 2);
    };
    this.addEventListener('pointermove', at, { passive: true });
    this.addEventListener('pointerdown', at, { passive: true });
    for (const k of ['pointerleave', 'pointerup', 'pointercancel']) this.addEventListener(k, (e) => { if (k === 'pointerleave' || e.pointerType !== 'mouse') this.lean(0, 0); }, { passive: true });
    tilting.add(this);
  }
  /** -1 to 1 each way: which corner is pressed down. */
  lean(x, y) {
    if (still.matches) return;
    this.ry.to(clamp(x, -1, 1) * 4); this.rx.to(clamp(y, -1, 1) * -4);
  }
}
customElements.define('glass-panel', GlassPanel);

let rest = null;
addEventListener('deviceorientation', (e) => {
  if (e.beta === null || e.gamma === null) return;
  rest ??= { b: e.beta, g: e.gamma };
  rest.b += (e.beta - rest.b) * 0.01; rest.g += (e.gamma - rest.g) * 0.01;   // however the phone is held becomes level
  for (const p of tilting) if (p.offsetParent) p.lean((e.gamma - rest.g) / 16, (e.beta - rest.b) / 16);
}, { passive: true });
