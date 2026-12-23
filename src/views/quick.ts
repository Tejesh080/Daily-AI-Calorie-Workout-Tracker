import { S, act, closeSheet, go, openSheet, sheetView } from '../app';
import { openActivity } from './train';
import { barcodeWay, openLog, openScan } from './food';
import { logDay, slotNow } from './today';
import { aiReady } from '../ai';
import { openAi, openPro } from './pro';
import { openWeight } from './weight';
import { openWater } from './water';
import { openSteps } from './steps';
import { inProgress, nextDay, peekDay, programme, sessionName } from '../logic';
import { stepGoal, stepsShown } from '../steps';
import { mlText, waterOf } from '../water';
import { esc, fmt, today } from '../util';
import { forDayLabel } from '../foodlog';
import { moveOf } from '../state';

/** Opens AI logging when it is available (a tester code for now); otherwise the sheet that explains it. */
function aiOr(open: () => void) {
  if (aiReady()) return open();
  openPro();
}

// The + button: one sheet with every way to log something. One thing leads, the search, or "What did you eat?" where the
// AI can read a meal; the rest is a list that says beside each what the day has of it already.

const I = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const qi = (icon: string) => `<span class="qi">${icon}</span>`;
const CAMERA = I('<path d="M4 8h3l2-2.5h6L17 8h3v11H4Z"/><circle cx="12" cy="13" r="3.5"/>');
const SEARCH = I('<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4-4"/>');
const BARCODE = I('<path d="M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3"/><path d="M8 9v6M11 9v6M14 9v6M17 9v6"/>');
const PENCIL = I('<path d="m4.5 19.5 1-4.2L16.1 4.7a1.9 1.9 0 0 1 2.7 0l.5.5a1.9 1.9 0 0 1 0 2.7L8.7 18.5Z"/><path d="m14 6.8 3.2 3.2"/>');
const LINE_ICON = {
  qweight: I('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M9 10a3 3 0 0 1 6 0M12 10l1.5-1.5"/>'),
  qwater: I('<path d="M12 3.5c3.2 4.1 5.5 7.2 5.5 10.2a5.5 5.5 0 0 1-11 0c0-3 2.3-6.1 5.5-10.2Z"/>'),
  qsteps: I('<path d="M8 3.5c1.6 0 2.5 1.9 2.5 4.3S9.6 11.5 8 11.5 5.5 10.2 5.5 7.8 6.4 3.5 8 3.5ZM6 14h4v1.5a2 2 0 0 1-4 0ZM16 8c1.6 0 2.5 1.9 2.5 4.3S17.6 16 16 16s-2.5-1.3-2.5-3.7S14.4 8 16 8ZM14 18.5h4V20a2 2 0 0 1-4 0Z"/>'),
  qtrain: I('<path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/>'),
  qactivity: I('<path d="M3 12h4l2.5-6 4 12 2.5-6H21"/>'),
};

export interface QuickLine {
  act: keyof typeof LINE_ICON;
  name: string;
  /** What the day has of it already ("1.75 L"), or what it leads to ("Upper body A"). Empty when there is nothing. */
  value: string;
}
/** The list under the search, for the day being looked at. Someone who walks has no workout to start, only activities to log. */
export function quickLines(d: string): QuickLine[] {
  const L = peekDay(d),
    kg = S.weights[d],
    steps = stepsShown(L, stepGoal(S.prefs)), // as Today says it, for a day that was only ticked too
    open = inProgress();
  const lines: QuickLine[] = [
    { act: 'qweight', name: 'Log weight', value: Number.isFinite(kg) ? `${kg.toFixed(1)} kg` : '' },
    { act: 'qwater', name: 'Log water', value: waterOf(L) ? mlText(waterOf(L)) : '' },
    { act: 'qsteps', name: 'Log steps', value: steps ? fmt(steps) : '' },
  ];
  // A workout that is open is gone on with, not started again.
  if (moveOf(S.prefs) !== 'walk') lines.push({ act: 'qtrain', name: open ? 'Open workout' : 'Start workout', value: open ? sessionName(open) : programme().s[nextDay()].n });
  return [...lines, { act: 'qactivity', name: 'Log an activity', value: 'Walk, run or sport' }];
}

/**
 * With AI logging on (a tester code until the paid tier), the + menu leads with "What did you eat?": the person types
 * or says the meal (the keyboard's own mic), or snaps it, and the AI fills it in. Without it, nothing about AI shows, so
 * the menu never offers something that cannot be used yet.
 */
const aiFirst = () =>
  `<button class="qask" data-act="qdescribe">${qi(PENCIL)}<span><b>What did you eat?</b><small>Type it, or say it with your keyboard’s mic</small></span></button><button class="card qcam" data-act="qsnap">${CAMERA}<b>Photo</b><span class="sr"> of your meal</span></button>`;

/** The search, and the barcode beside it (Safari on an old phone cannot scan one, only take it typed: barcodeWay()). */
const findFood = (leads: boolean) =>
  `${leads ? `<button class="qask" data-act="qsearch">${qi(SEARCH)}<span><b>Search food</b></span></button>` : `<button class="card qfind" data-act="qsearch">${qi(SEARCH)}<b>Search food</b></button>`}<button class="card qcam" data-act="qscan">${BARCODE}<b>${barcodeWay()}</b></button>`;

const chev = '<svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';

export const quickSheet = () => ({
  title: 'Add',
  // On a day other than today, say so before anything is logged.
  sub: esc(forDayLabel(logDay(), today())) || undefined,
  body: `<div class="qtop">${aiReady() ? aiFirst() : ''}${findFood(!aiReady())}</div><div class="card led qlist">${quickLines(logDay())
    .map((l) => `<div class="lrow"><button class="lgo" data-act="${l.act}">${qi(LINE_ICON[l.act])}<span class="qn"><b>${l.name}</b>${l.value ? ` <span class="qv num">${esc(l.value)}</span>` : ''}</span>${chev}</button></div>`)
    .join('')}</div>`,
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
