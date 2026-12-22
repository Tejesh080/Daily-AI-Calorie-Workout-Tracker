// The Android home screen widget: today's calories left, protein and water. The app sends ready-made lines to the
// native side after every save; the widget only shows them. It holds an empty day too, for when the date has moved
// on and the app has not been opened yet.
import { Capacitor, registerPlugin } from '@capacitor/core';
import type { State } from './state';
import { totals } from './logic';
import { val } from './nutrients';
import { fmt } from './util';
import { mlText, waterGoal, waterOf } from './water';

export interface WidgetData {
  date: string;
  kcal: string;
  protein: string;
  water: string;
  /** How much of the calorie target is eaten, 0 to 100. */
  pct: number;
  emptyKcal: string;
  emptyProtein: string;
  emptyWater: string;
}

const kcalLine = (left: number) => (left >= 0 ? `${fmt(left)} kcal left` : `${fmt(-left)} kcal over`);

export function widgetData(s: State, date: string): WidgetData {
  const L = s.days[date],
    t = totals(L?.e ?? []),
    kcal = Math.round(val(t, 'kcal')),
    protein = Math.round(val(t, 'protein')),
    T = s.targets,
    goal = mlText(waterGoal(s.prefs));
  return {
    date,
    kcal: kcalLine(T.kcal - kcal),
    protein: `${fmt(protein)} of ${fmt(T.protein)} g protein`,
    water: `${mlText(waterOf(L))} of ${goal} water`,
    pct: T.kcal > 0 ? Math.min(100, Math.round((kcal / T.kcal) * 100)) : 0,
    emptyKcal: kcalLine(T.kcal),
    emptyProtein: `0 of ${fmt(T.protein)} g protein`,
    emptyWater: `0 ml of ${goal} water`,
  };
}

const Widget = registerPlugin<{ update(d: WidgetData): Promise<void> }>('TodayWidget');

/** What the widget gets before the app is set up or after everything was deleted: with no numbers it asks to open the app. */
const NOTHING: WidgetData = { date: '', kcal: '', protein: '', water: '', pct: 0, emptyKcal: '', emptyProtein: '', emptyWater: '' };

/** Sends today's numbers to the home screen widget. Only in the Android app; never lets a widget problem show. */
export function pushWidget(s: State | undefined, date: string) {
  if (!s || Capacitor.getPlatform() !== 'android') return;
  try {
    Widget.update(s.profile ? widgetData(s, date) : NOTHING).catch(() => {});
  } catch {
    /* an older app build without the widget */
  }
}
