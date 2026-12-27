import { S, act, closeSheet, go, openSheet, sheetView } from '../app';
import { openActivity } from './train';
import { barcodeWay, openLog, openScan } from './food';
import { logDay, slotNow } from './today';
import { aiReady } from '../ai';
import { aiFirst } from './aifirst';
import { aiOffered, openAi, openPro } from './pro';
import { openWeight } from './weight';
import { openWater } from './water';
import { openSteps } from './steps';
import { inProgress } from '../logic';
import { esc, today } from '../util';
import { forDayLabel } from '../foodlog';
import { moveOf } from '../state';

/** Opens AI logging when it is on; otherwise the sheet that says what it is and that an account turns it on. */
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
  /** The colour this has everywhere in the app: food, water, body, training. */
  c: string;
}
const I = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
// Snap and Describe are not tiles: they lead the menu as "What did you eat?", wherever AI logging is on or an account can
// turn it on (aiOffered()). Who has neither is offered nothing that cannot be used.
export const QUICK: Tile[] = [
  { act: 'qsearch', name: 'Search food', sub: '', icon: I('<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4-4"/>'), c: 'eaten' },
  { act: 'qscan', name: 'Scan barcode', sub: '', icon: I('<path d="M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3"/><path d="M8 9v6M11 9v6M14 9v6M17 9v6"/>'), c: 'eaten' },
  { act: 'qweight', name: 'Log weight', sub: '', icon: I('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M9 10a3 3 0 0 1 6 0M12 10l1.5-1.5"/>'), c: 'pro' },
  { act: 'qwater', name: 'Log water', sub: '', icon: I('<path d="M12 3.5c3.2 4.1 5.5 7.2 5.5 10.2a5.5 5.5 0 0 1-11 0c0-3 2.3-6.1 5.5-10.2Z"/>'), c: 'water' },
  { act: 'qsteps', name: 'Log steps', sub: '', icon: I('<path d="M8 3.5c1.6 0 2.5 1.9 2.5 4.3S9.6 11.5 8 11.5 5.5 10.2 5.5 7.8 6.4 3.5 8 3.5ZM6 14h4v1.5a2 2 0 0 1-4 0ZM16 8c1.6 0 2.5 1.9 2.5 4.3S17.6 16 16 16s-2.5-1.3-2.5-3.7S14.4 8 16 8ZM14 18.5h4V20a2 2 0 0 1-4 0Z"/>'), c: 'pro' },
  { act: 'qtrain', name: 'Start workout', sub: '', icon: I('<path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/>'), c: 'fat' },
  { act: 'qactivity', name: 'Log an activity', sub: 'Walk, run or sport', icon: I('<path d="M3 12h4l2.5-6 4 12 2.5-6H21"/>'), c: 'fat' },
];

/** A tile's name where it depends: a workout that is open is not started again, and Safari cannot scan. */
const tileName = (t: Tile) => (t.act === 'qtrain' && inProgress() ? 'Open workout' : t.act === 'qscan' ? barcodeWay() : t.name);

export const quickSheet = () => ({
  title: 'Add',
  // On a day other than today, say so before anything is logged.
  sub: esc(forDayLabel(logDay(), today())) || undefined,
  // Someone who walks has no workout to start, only activities to log.
  body: `${aiOffered() ? aiFirst() : ''}<div class="qgrid">${QUICK.filter((t) => t.act !== 'qtrain' || moveOf(S.prefs) !== 'walk').map(
    (t) => `<button class="card qt" data-act="${t.act}" style="--c:var(--${t.c})"><span class="qi">${t.icon}</span><span><b>${tileName(t)}</b>${t.sub ? `<small>${t.sub}</small>` : ''}</span></button>`,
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
