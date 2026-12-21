import { S, act, render, reportError, save, toast } from '../app';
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
    { k: 'log', label: "Log today's food", hint: '' },
    ...(move === 'walk' ? [] : [move === 'home' ? { k: 'gym' as const, label: 'Workout days', hint: 'Only on your workout days' } : { k: 'gym' as const, label: 'Gym days', hint: 'Only on your gym days' }]),
  ];
}

/** Re-plans the next 7 days of reminders. Safe to call often; does nothing on the website. */
export async function syncReminders() {
  if (!isNative()) return;
  try {
    const prefs = S.prefs.remind ?? {};
    const any = rows().some((r) => prefs[r.k]);
    if (any && !(await notificationsAllowed(false))) return;
    const plan = planReminders(new Date(), prefs, workoutDays(S.prefs), programme().s[nextDay()].n, (d) => ({
      weighed: S.weights[d] != null,
      logged: S.days[d]?.e.length ?? 0,
      trained: sessions().some((s) => s.done && s.date === d),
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

export function remindCard() {
  const on = S.prefs.remind ?? {};
  const native = isNative();
  return `<div class="sec"><h2>Reminders</h2></div><div class="card">
  <p class="note">${native ? "Off unless you turn them on. Each one is skipped once you have done it that day." : 'Reminders work in the Android app.'}</p>
  <div class="rmd">${rows().map(
    (r) => `<div class="rmrow">${switchRow('remind', !!on[r.k], r.label, r.hint, ` data-k="${r.k}"${native ? '' : ' disabled'}`)}${
      on[r.k] ? `<label class="rmat">At<input type="time" aria-label="${r.label} time" data-remind="${r.k}" value="${on[r.k]}"></label>` : ''
    }</div>`,
  ).join('')}</div></div>`;
}

act({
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
      haptic('tap');
    }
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
