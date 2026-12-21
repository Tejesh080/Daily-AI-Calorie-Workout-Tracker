import { S, act, closeSheet, go, openSheet, sheetView } from '../app';
import { openActivity } from './train';
import { openLog, openScan } from './food';
import { logDay, slotNow } from './today';
import { aiReady } from '../ai';
import { openPro } from './pro';
import { openWeight } from './weight';
import { openWater } from './water';
import { openSteps } from './steps';
import { esc, today } from '../util';
import { forDayLabel } from '../foodlog';
import { moveOf } from '../state';

/** The AI sheet loads the first time it is opened, not with the app (it is fetched in idle time after start). */
const openAi = (...a: Parameters<typeof import('./ai').openAi>) => import('./ai').then((m) => m.openAi(...a));

/** Opens AI logging when it is available (a tester code for now); otherwise the sheet that explains it. */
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
}
const I = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const CAMERA = I('<path d="M4 8h3l2-2.5h6L17 8h3v11H4Z"/><circle cx="12" cy="13" r="3.5"/>');
// Snap and Describe are not tiles: they only show, as "What did you eat?", once AI logging is on for the phone, so
// the menu never offers something that cannot be used yet.
export const QUICK: Tile[] = [
  { act: 'qsearch', name: 'Search food', sub: '', icon: I('<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4-4"/>'), bg: 'var(--panel2)', fg: 'var(--ink)' },
  { act: 'qscan', name: 'Scan barcode', sub: '', icon: I('<path d="M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3"/><path d="M8 9v6M11 9v6M14 9v6M17 9v6"/>'), bg: 'var(--panel2)', fg: 'var(--ink)' },
  { act: 'qweight', name: 'Log weight', sub: '', icon: I('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M9 10a3 3 0 0 1 6 0M12 10l1.5-1.5"/>'), bg: 'var(--panel2)', fg: 'var(--ink)' },
  { act: 'qwater', name: 'Add water', sub: '', icon: I('<path d="M12 3.5c3.2 4.1 5.5 7.2 5.5 10.2a5.5 5.5 0 0 1-11 0c0-3 2.3-6.1 5.5-10.2Z"/>'), bg: 'var(--panel2)', fg: 'var(--ink)' },
  { act: 'qsteps', name: 'Add steps', sub: '', icon: I('<path d="M8 3.5c1.6 0 2.5 1.9 2.5 4.3S9.6 11.5 8 11.5 5.5 10.2 5.5 7.8 6.4 3.5 8 3.5ZM6 14h4v1.5a2 2 0 0 1-4 0ZM16 8c1.6 0 2.5 1.9 2.5 4.3S17.6 16 16 16s-2.5-1.3-2.5-3.7S14.4 8 16 8ZM14 18.5h4V20a2 2 0 0 1-4 0Z"/>'), bg: 'var(--panel2)', fg: 'var(--ink)' },
  { act: 'qtrain', name: 'Start workout', sub: '', icon: I('<path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/>'), bg: 'var(--panel2)', fg: 'var(--ink)' },
  { act: 'qactivity', name: 'Log an activity', sub: 'Walk, run or sport', icon: I('<path d="M3 12h4l2.5-6 4 12 2.5-6H21"/>'), bg: 'var(--panel2)', fg: 'var(--ink)' },
];

/**
 * With AI logging on (a tester code until the paid tier), the + menu leads with "What did you eat?": the person types
 * or says the meal (the keyboard's own mic), or snaps it, and the AI fills it in. Without it, nothing about AI shows.
 */
const aiFirst = () =>
  `<div class="qai"><button class="qask" data-act="qdescribe"><span class="qi">${I('<path d="M12 3.5 13.6 8 18 9.5l-4.4 1.6L12 15.5l-1.6-4.4L6 9.5 10.4 8Z"/>')}</span><span><b>What did you eat?</b><small>Type it, or say it with your keyboard's mic</small></span></button><button class="qcam" data-act="qsnap" aria-label="Snap a meal: log it from a photo">${CAMERA}</button></div>`;

export const quickSheet = () => ({
  title: 'Add',
  // On a day other than today, say so before anything is logged.
  sub: esc(forDayLabel(logDay(), today())) || undefined,
  // Someone who walks has no workout to start, only activities to log.
  body: `${aiReady() ? aiFirst() : ''}<div class="qgrid">${QUICK.filter((t) => t.act !== 'qtrain' || moveOf(S.prefs) !== 'walk').map(
    (t) => `<button class="qt" data-act="${t.act}"><span class="qi" style="--qb:${t.bg};--qc:${t.fg}">${t.icon}</span><span><b>${t.name}</b>${t.sub ? `<small>${t.sub}</small>` : ''}</span></button>`,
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
  qwater: () => openWater(logDay()),
  qsteps: () => openSteps(logDay()),
  qtrain() {
    closeSheet();
    go('train');
  },
  qactivity: () => openActivity(logDay()),
});
