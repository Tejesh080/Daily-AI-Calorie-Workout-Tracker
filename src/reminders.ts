// Daily reminders, planned as one-off notifications for the next 7 days. The plan is redone whenever the app
// opens or the day's log changes, so a reminder for something already done today is dropped.

export type RemindKind = 'weigh' | 'log' | 'gym';
/** "HH:MM" when a reminder is on; missing when off. */
export type RemindPrefs = Partial<Record<RemindKind, string>>;
export interface DayFacts { weighed: boolean; logged: number; trained: boolean }
export interface Planned { id: number; kind: RemindKind; at: Date; title: string; body: string }

/** Each kind owns ids from its base to base + 99 (base + day offset), so ours never clash with anything else. */
export const REMIND_IDS: Record<RemindKind, number> = { weigh: 9100, log: 9200, gym: 9300 };
export const isReminderId = (id: number) => id >= 9100 && id < 9400;
export const DEFAULT_TIMES: Record<RemindKind, string> = { weigh: '07:30', log: '20:30', gym: '17:30' };
export const validTime = (t: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);

const pad = (n: number) => String(n).padStart(2, '0');
const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const COPY: Record<RemindKind, (session: string) => { title: string; body: string }> = {
  weigh: () => ({ title: 'Morning weigh-in', body: 'Same scale, before breakfast.' }),
  log: () => ({ title: "Log today's food", body: 'A minute now keeps your calories and protein right.' }),
  gym: (s) => ({ title: 'Workout day', body: `${s} is next.` }),
};

/**
 * @param gymDays planned workout days, Monday = 0
 * @param session the name of the next session in the rotation
 */
export function planReminders(now: Date, prefs: RemindPrefs, gymDays: number[], session: string, facts: (iso: string) => DayFacts, days = 7): Planned[] {
  const out: Planned[] = [];
  const todayIso = isoOf(now);
  for (const kind of ['weigh', 'log', 'gym'] as RemindKind[]) {
    const t = prefs[kind];
    if (!t || !validTime(t)) continue;
    const [h, m] = t.split(':').map(Number);
    for (let i = 0; i < days; i++) {
      const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, h, m);
      if (at <= now) continue;
      const d = isoOf(at);
      if (kind === 'gym' && !gymDays.includes((at.getDay() + 6) % 7)) continue;
      if (d === todayIso) {
        const f = facts(d);
        if ((kind === 'weigh' && f.weighed) || (kind === 'log' && f.logged >= 3) || (kind === 'gym' && f.trained)) continue;
      }
      out.push({ id: REMIND_IDS[kind] + i, kind, at, ...COPY[kind](session) });
    }
  }
  return out;
}
