import { MAX_MS, reduced } from './motion';

// The light while the AI reads a meal (the owner, 24 December 2026: "stylish and subtle lights ... don't just copy ios siri
// lights just inspire and create one for our app uniquely ... for our app colours"). The phone is the glass that is being
// filled: a faint rim lies round the screen, and two threads of light run round it, lime ahead and warm orange behind, the
// colours of progress and of calories. Four small glows do it, moved by the graphics chip alone, so a cheap phone keeps up.

let el: HTMLElement | null = null;
let gone: ReturnType<typeof setTimeout> | undefined;

/** Lights the rim, or lets it fade. It lies over everything, takes no tap and is not read out. */
export function rim(on: boolean) {
  if (typeof document === 'undefined') return;
  if (on) {
    if (reduced()) return; // standing still it would be a stray line
    clearTimeout(gone);
    if (!el) {
      el = document.createElement('div');
      el.className = 'rim';
      el.setAttribute('aria-hidden', 'true');
      const half = '<span><i class="rv"></i><i class="rh"></i></span>';
      el.innerHTML = half + half; // the second is the first, turned round
      document.body.append(el);
      void el.offsetWidth; // painted dark once, so it fades in
    }
    el.classList.add('on');
    return;
  }
  if (!el) return;
  el.classList.remove('on');
  clearTimeout(gone);
  gone = setTimeout(() => {
    el?.remove();
    el = null;
  }, MAX_MS);
}
