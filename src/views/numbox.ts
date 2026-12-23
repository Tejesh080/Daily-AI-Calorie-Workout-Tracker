import { figEms } from './todaybits';

// Boxes that are as large as what is in them: a number with its unit right behind it, and a name that takes the lines it
// needs. The browser can do that by itself only in its newest versions, so the box is measured here as it is typed in.

/**
 * A number to type in, with its unit. `hint` is what an empty box shows. It is a text box with the keyboard for numbers:
 * a number box says that it is empty while "12." is being typed, and would shrink around it.
 */
export const numBox = (attrs: string, value: string, unit = '', hint = '–') =>
  `<span class="nbx"${hint === '–' ? ' data-none' : ''}><input ${attrs} type="text" inputmode="decimal" autocomplete="off" value="${value}" placeholder="${hint}" style="--w:${figEms(value || hint)}">${unit ? `<small aria-hidden="true">${unit}</small>` : ''}</span>`;
/** After a number was typed or set: the box takes its new width. */
export const fitNum = (el: HTMLInputElement) => el.style.setProperty('--w', String(figEms(el.value || el.placeholder || '–')));

/** A name in a box that grows with it. The words stand once more behind the box, unseen, and give it its height. */
export const growBox = (attrs: string, value: string, hint = '') =>
  `<span class="grow" data-v="${value || hint}"><textarea ${attrs} rows="1" autocomplete="off"${hint ? ` placeholder="${hint}"` : ''}>${value}</textarea></span>`;

if (typeof document !== 'undefined')
  document.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.closest?.('.nbx')) fitNum(t);
    const g = t.closest?.<HTMLElement>('.grow');
    if (!g) return;
    if (t.value.includes('\n')) t.value = t.value.replace(/\n+/g, ' '); // a name is one line, whatever the Enter key puts in
    g.dataset.v = t.value || t.placeholder;
  });
