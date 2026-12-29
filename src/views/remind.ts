import { S, act, render, pulled, replaced, reportError, save, tab, toast } from '../app';
import { nextDay, programme, sessions } from '../logic';
import { haptic, isNative, notificationsAllowed, scheduleReminders } from '../native';
import { moveOf, workoutDays } from '../state';
import { DEFAULT_TIMES, planReminders, validTime, type RemindKind } from '../reminders';

// Reminders in Settings, and keeping the scheduled notifications in step with the log.

/** The reminders there are. Someone who walks picked no workout days, so there is none for them. */
function rows(): { k: RemindKind; label: string; hint: string }[] {
  const move = moveOf(S.prefs);
  return [
    { k: 'weigh', label: 'Morning weigh-in', hint: '' },
    { k: 'log', label: 'Log today’s food', hint: '' },
    ...(move === 'walk' ? [] : [{ k: 'gym' as const, label: 'Workout', hint: `Only on your ${move === 'home' ? 'workout' : 'gym'} days` }]),
  ];
}

/** How many of them are on, for the line in Settings. */
export const remindersOn = () => rows().filter((r) => S.prefs.remind?.[r.k]).length;

/** A reminder is on but the phone shows nothing from this app: after a restore on a new phone, or switched off in Android. */
let silent = false;

/** How many were on when they were last planned on this phone. */
let planned = 0;
/** Re-plans the next 7 days of reminders. Safe to call often; does nothing on the website. */
export async function syncReminders() {
  if (!isNative()) return;
  try {
    const prefs = S.prefs.remind ?? {};
    planned = remindersOn();
    const any = rows().some((r) => prefs[r.k]);
    const was = silent;
    silent = any && !(await notificationsAllowed(false));
    if (silent !== was && tab === 'settings') render();
    if (silent) return;
    const plan = planReminders(new Date(), prefs, workoutDays(S.prefs), programme().s[nextDay()].n, (d) => ({
      weighed: S.weights[d] != null,
      logged: S.days[d]?.e.length ?? 0,
      // Whoever played badminton is left alone for the day. A walk the phone counted by itself does not call the reminder off.
      trained: sessions().some((s) => s.done && s.date === d && !(s.hc && s.name === 'Walk')),
    }));
    await scheduleReminders(plan);
  } catch (e) {
    reportError(e);
  }
}

/** A settings list row: label and note on the left, the switch on the right. */
export function switchRow(act: string, on: boolean, label: string, note = '', extra = '') {
  return `<button class="switch srow" data-act="${act}"${extra} aria-pressed="${on}"><span><b>${label}</b>${note ? `<small>${note}</small>` : ''}</span><i></i></button>`;
}

export function remindCard(native = isNative()) {
  const on = S.prefs.remind ?? {};
  // The website cannot remind anybody: one line says where it works, and there are no switches that cannot be switched.
  if (!native) return '<div class="card"><h2>Reminders</h2><p class="note">Reminders work in the Android app.</p></div>';
  return `<div class="card"><h2>Reminders</h2>
  <p class="note">Off unless you turn them on. Each one is skipped once you have done it that day.</p>
  <div class="rmd">${rows().map(
    (r) => `<div class="rmrow">${switchRow('remind', !!on[r.k], r.label, r.hint, ` data-k="${r.k}"`)}${
      on[r.k] ? `<label class="rmat"><span>At</span><input type="time" aria-label="${r.label} time" data-remind="${r.k}" value="${on[r.k]}"></label>` : ''
    }</div>`,
  ).join('')}</div>${silent ? '<p class="warn">Notifications are off for this app, so reminders can’t show. <button class="link" data-act="remindon">Turn on notifications</button></p>' : ''}</div>`;
}
replaced.push(() => void askReminders());
// They come with the account as well. One that is new here needs this phone's permission; otherwise the plan is only made
// again, because what was done on another phone today needs no reminder on this one.
pulled.push(() => void askReminders(remindersOn() > planned));
/** Reminders that came with a backup need this phone's permission too: ask for it once, then plan them. */
async function askReminders(ask = rows().some((r) => S.prefs.remind?.[r.k])) {
  const ok = !ask || !isNative() || (await notificationsAllowed(true));
  await syncReminders();
  return ok;
}

act({
  async remindon() {
    if (!(await askReminders(true))) toast('Open Android settings, then Apps, Cals and Reps, Notifications, and allow them.');
  },
  async remind(k) {
    const kind = k as RemindKind;
    const cur = { ...(S.prefs.remind ?? {}) };
    if (cur[kind]) delete cur[kind];
    else {
      if (!(await notificationsAllowed(true))) {
        toast('Notifications are off for this app. Turn them on in Android settings, then try again.');
        return;
      }
      cur[kind] = DEFAULT_TIMES[kind];
    }
    haptic('tap');
    S.prefs.remind = cur;
    save();
    render(true);
    void syncReminders();
  },
});

if (typeof document !== 'undefined') {
  document.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    const k = t.dataset?.remind as RemindKind | undefined;
    if (!k || !S.prefs.remind?.[k] || !validTime(t.value)) return;
    S.prefs.remind = { ...S.prefs.remind, [k]: t.value };
    save();
    void syncReminders();
  });
}
