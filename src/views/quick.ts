import { act, closeSheet, go, openSheet, sheetView } from '../app';
import { openActivity } from './train';
import { openLog, openScan } from './food';
import { logDay, slotNow } from './today';
import { aiReady } from '../ai';
import { openPro } from './pro';
import { openWeight } from './weight';
import { esc, today } from '../util';
import { forDayLabel } from '../foodlog';

/** The AI sheet loads the first time it is opened, not with the app (it is fetched in idle time after start). */
const openAi = (...a: Parameters<typeof import('./ai').openAi>) => import('./ai').then((m) => m.openAi(...a));

/** Opens AI logging when it is available (Pro, signed in, or a demo build); otherwise shows what Pro is. */
function aiOr(open: () => void) {
  if (aiReady()) return open();
  openPro();
}

// The + button: one sheet with every way to log something.

interface Tile {
  act: string;
  name: string;
  sub: string;
  icon: string;
  bg: string;
  fg: string;
  pro?: boolean;
}
const I = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
export const QUICK: Tile[] = [
  { act: 'qsearch', name: 'Search food', sub: '', icon: I('<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4-4"/>'), bg: 'var(--panel2)', fg: 'var(--ink)' },
  { act: 'qscan', name: 'Scan barcode', sub: '', icon: I('<path d="M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3"/><path d="M8 9v6M11 9v6M14 9v6M17 9v6"/>'), bg: 'var(--panel2)', fg: 'var(--ink)' },
  { act: 'qsnap', name: 'Snap a meal', sub: 'From a photo', icon: I('<path d="M4 8h3l2-2.5h6L17 8h3v11H4Z"/><circle cx="12" cy="13" r="3.5"/>'), bg: 'var(--panel2)', fg: 'var(--ink)', pro: true },
  { act: 'qdescribe', name: 'Describe meal', sub: 'In your own words', icon: I('<path d="M12 3.5 13.6 8 18 9.5l-4.4 1.6L12 15.5l-1.6-4.4L6 9.5 10.4 8Z"/><path d="M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7Z"/>'), bg: 'var(--panel2)', fg: 'var(--ink)', pro: true },
  { act: 'qweight', name: 'Log weight', sub: '', icon: I('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M9 10a3 3 0 0 1 6 0M12 10l1.5-1.5"/>'), bg: 'var(--panel2)', fg: 'var(--ink)' },
  { act: 'qtrain', name: 'Start workout', sub: '', icon: I('<path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/>'), bg: 'var(--panel2)', fg: 'var(--ink)' },
  { act: 'qactivity', name: 'Log an activity', sub: 'Walk, run or sport', icon: I('<path d="M3 12h4l2.5-6 4 12 2.5-6H21"/>'), bg: 'var(--panel2)', fg: 'var(--ink)' },
];

/**
 * With AI logging on (a tester code until the paid tier), the + menu leads with "What did you eat?": the person types
 * or says the meal (the keyboard's own mic), or snaps it, and the AI fills it in. The separate Snap and Describe tiles
 * go, so nothing is offered twice. Without it the menu is as before.
 */
const aiFirst = () =>
  `<div class="qai"><button class="qask" data-act="qdescribe"><span class="qi">${I('<path d="M12 3.5 13.6 8 18 9.5l-4.4 1.6L12 15.5l-1.6-4.4L6 9.5 10.4 8Z"/>')}</span><span><b>What did you eat?</b><small>Type it, or say it with your keyboard's mic</small></span></button><button class="qcam" data-act="qsnap" aria-label="Snap a meal: log it from a photo">${QUICK.find((t) => t.act === 'qsnap')!.icon}</button></div>`;

export const quickSheet = () => ({
  title: 'Add',
  // On a day other than today, say so before anything is logged.
  sub: esc(forDayLabel(logDay(), today())) || undefined,
  body: `${aiReady() ? aiFirst() : ''}<div class="qgrid">${QUICK.filter((t) => !(aiReady() && t.pro)).map(
    (t) =>
      `<button class="qt" data-act="${t.act}"><span class="qi" style="--qb:${t.bg};--qc:${t.fg}">${t.icon}</span>${t.pro ? '<span class="pro" data-t="PRO" aria-hidden="true"></span>' : ''}<span><b>${t.name}</b>${t.pro ? '<span class="sr">, Pro feature.</span>' : ''}${t.sub ? `<small>${t.sub}</small>` : ''}</span></button>`,
  ).join('')}</div>`,
});
sheetView('quick', quickSheet);

act({
  quickadd() {
    openSheet('quick');
  },
  qsearch: () => openLog(slotNow(), logDay(), true),
  qscan: () => openScan(slotNow(), logDay()),
  qsnap: () => aiOr(() => openAi('photo', slotNow(), logDay())),
  qdescribe: () => aiOr(() => openAi('describe', slotNow(), logDay())),
  qweight: () => openWeight(logDay()),
  qtrain() {
    closeSheet();
    go('train');
  },
  qactivity: () => openActivity(logDay()),
});
