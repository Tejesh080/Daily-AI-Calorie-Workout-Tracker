// Spreadsheet export of the food log, for the user's own records or a dietitian.
import { entryName } from './foods';
import { I, val, type NKey } from './nutrients';
import { SLOTS, SLOT_NAME, type DayLog, type Entry } from './state';

/** One CSV field: quoted when needed, and never read by a spreadsheet as a formula. */
export function csvCell(s: string): string {
  let t = String(s);
  if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
  return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

const one = (x: number) => String(Math.round(x * 10) / 10);
/** A nutrient as a number, or nothing when it is not known: a 0 would say there is none. */
const cell = (e: Entry, k: NKey, text: (x: number) => string = one) => (e.v[I[k]] == null ? '' : text(val(e.v, k)));

export function foodLogCsv(days: Record<string, DayLog>): string {
  const rows = [['Date', 'Meal', 'Food', 'Grams', 'Energy (kcal)', 'Protein (g)', 'Carbs (g)', 'Fat (g)', 'Fibre (g)'].join(',')];
  for (const date of Object.keys(days).sort()) {
    const es = [...days[date].e].sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot));
    for (const e of es)
      rows.push(
        [date, SLOT_NAME[e.slot], csvCell(entryName(e)), e.g == null ? '' : one(e.g), cell(e, 'kcal', (x) => String(Math.round(x))), cell(e, 'protein'), cell(e, 'carbs'), cell(e, 'fat'), cell(e, 'fibre')].join(','),
      );
  }
  return rows.join('\r\n') + '\r\n';
}
