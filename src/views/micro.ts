import { S } from '../app';
import { META, fmtAmount, hasGap, microAmount, microTargets, shownAmount, type NKey, type NVec } from '../nutrients';
import { clamp } from '../util';

// Page-free building blocks for nutrient totals, shared by Today and Meals (and testable without a DOM).

/** After a total that is only a lower bound, because some foods have no number for it: "at least 16 g" read as an order. */
const MORE = ', maybe&nbsp;more';

/**
 * The micronutrient rows with how many are at target, shared by the card here and Today's macro card. A total no
 * food has data for says "not known", not "0, maybe more"; one that is partly estimated from similar foods says
 * "about" (src/estimate.ts). The count matches Today's "8 of 20 at target" (nutrientRings() in todaybits.ts).
 */
export function microRows(tot: NVec, gaps: ReadonlySet<NKey> = new Set(), est: ReadonlySet<NKey> = new Set()) {
  const p = S.profile;
  if (!p) return null;
  const list = microTargets(p, S.targets);
  let onTarget = 0,
    counted = 0,
    partial = 0,
    estimated = 0,
    unknown = 0;
  // Each row also goes into one group for the Nutrients sheet: limits and amounts with no target (keep low), targets
  // not reached yet (below, least reached first), and targets reached (met).
  const groups: Record<MicroGroup, { html: string; pct: number }[]> = { low: [], below: [], met: [] };
  const put = (g: MicroGroup, html: string, pct = 0) => (groups[g].push({ html, pct }), html);
  const rows = list
    .map((m) => {
      const x = microAmount(tot, m.key);
      const meta = META[m.key];
      const gap = hasGap(gaps, m.key);
      const guess = !gap && (m.key === 'omega3' ? est.has('epa') || est.has('dha') : est.has(m.key));
      const none = gap && x === 0;
      if (none) unknown++;
      else if (gap) partial++;
      if (guess) estimated++;
      const pre = guess ? 'about ' : '',
        post = gap && !none ? MORE : '';
      if (m.kind === 'info') return put('low', `<div class="mi"><span>${meta.label}</span><small>${none ? 'not known' : `${pre}${fmtAmount(x, meta.unit)}&nbsp;${meta.unit}${post}`}</small></div>`);
      if (none) {
        if (m.kind === 'min') counted++;
        return put(m.kind === 'max' ? 'low' : 'below', `<div class="mi unk"><span>${meta.label}</span><small>not known</small><i></i></div>`, -1);
      }
      // Green, amber and red go by the rounded numbers in the row: "2.5 / 2.5 mg" is at target.
      const pct = (shownAmount(x, meta.unit) / shownAmount(m.v, meta.unit)) * 100;
      let cls = '';
      if (m.kind === 'min') {
        counted++;
        if (pct >= 100) {
          cls = 'ok';
          onTarget++;
        } else if (gap) cls = 'part';
        else if (pct < 50) cls = 'low';
      } else if (pct > 100) cls = 'over';
      else if (gap) cls = 'part';
      // Within a tenth of a limit, as Today's nutrient cells say "At" or "Near the 25 g limit".
      else if (pct >= 90) cls = 'near';
      const amount = `${pre}${fmtAmount(x, meta.unit)}`;
      const label = m.kind === 'max' ? `${amount}&nbsp;${meta.unit}${post}, limit&nbsp;${fmtAmount(m.v, meta.unit)}&nbsp;${meta.unit}` : `${amount} of&nbsp;${fmtAmount(m.v, meta.unit)}&nbsp;${meta.unit}${post}`;
      const html = `<div class="mi ${cls}"><span>${meta.label}</span><small>${label}</small><i><b style="width:${clamp(pct, 0, 100).toFixed(0)}%"></b></i></div>`;
      return put(m.kind === 'max' ? 'low' : cls === 'ok' ? 'met' : 'below', html, pct);
    })
    .join('');
  const lines = [
    'Targets: the official ones for India (ICMR-NIN, 2020), for your age and sex.',
    ...(partial ? ['Maybe more: for some foods this is not known.'] : []),
    ...(estimated ? ['About: partly estimated from a similar food.'] : []),
    ...(unknown ? ['Not known: no food here has a number for it.'] : []),
    ...(partial ? ['Not known for Indian dishes: vitamin B12, sugar and omega-3.'] : []),
  ];
  const note = lines.join('<br>');
  const html = (g: MicroGroup) => groups[g].map((r) => r.html).join('');
  // Below target: the furthest from it first, and the ones no food has data for last.
  groups.below.sort((a, b) => (a.pct < 0 ? 1 : b.pct < 0 ? -1 : a.pct - b.pct));
  return { rows, onTarget, counted, note, low: html('low'), below: html('below'), met: html('met'), belowCount: groups.below.length };
}
/** The groups of the Nutrients sheet: keep low (limits, and amounts with no target), below target, at target. */
export type MicroGroup = 'low' | 'below' | 'met';

export function microCard(tot: NVec, open = false, title = 'Vitamins and minerals', gaps: ReadonlySet<NKey> = new Set()) {
  const m = microRows(tot, gaps);
  if (!m) return '';
  return `<details class="card sesd" ${open ? 'open' : ''} style="margin-top:12px"><summary><span><span class="ct">${title}</span><small>${m.onTarget} of ${m.counted} covered</small></span></summary>
  <div class="micros">${m.rows}</div>
  <p class="note" style="margin-top:10px">${m.note}</p></details>`;
}
