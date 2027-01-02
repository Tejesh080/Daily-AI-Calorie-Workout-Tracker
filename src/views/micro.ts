import { S } from '../app';
import { META, fmtAmount, hasGap, microAmount, microTargets, shownAmount, type NKey, type NVec } from '../nutrients';
import { clamp } from '../util';
import { tw, twAttr } from '../motion';

// The vitamins and minerals of a day as things to look at: twenty quiet tiles, each with a thin bar that is full when the day has
// enough (2 January 2027; they filled up like jars and turned lime), a dial with a petal for each, and four tiles for what to keep low (owner, 27 December 2026: "change the nutrients
// option to micro nutrition and make its interface better"). Page-free, so it can be tested without a DOM.

export type MicroKey = NKey | 'omega3';
/** ok: reached. part: not reached, as far as is known. near, over: a limit. unk: no food of the day has a number. info: no target. */
export type MicroState = 'ok' | 'part' | 'near' | 'over' | 'unk' | 'info' | '';
export interface Micro {
  key: MicroKey;
  /** "Vitamin C". */
  name: string;
  unit: string;
  kind: 'min' | 'max' | 'info';
  state: MicroState;
  /** The amount, its target (0 without one), and how much of it that is, by the rounded numbers on screen. */
  x: number;
  target: number;
  part: number;
  /** Partly estimated from a similar food, and whether some foods have no number for it. */
  guess: boolean;
  gap: boolean;
  /** "2.5 of 2.5 mg", "1,820 mg, limit 2,000 mg", "about 16 g, maybe more", "not known". */
  text: string;
}

/** After a total that is only a lower bound, because some foods have no number for it: "at least 16 g" read as an order. */
const MORE = ', maybe&nbsp;more';

/** What stands large on a nutrient's tile: its sign, as on a pack of tablets. */
const wheat = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21V9"/><path d="M12 9c-1.9-1.3-1.9-4 0-6 1.9 2 1.9 4.7 0 6ZM12 13.5c-2.7.2-4.4-1.3-4.7-4 2.7 0 4.5 1.4 4.7 4ZM12 13.5c2.7.2 4.4-1.3 4.7-4-2.7 0-4.5 1.4-4.7 4ZM12 18.3c-2.7.2-4.4-1.3-4.7-4 2.7 0 4.5 1.4 4.7 4ZM12 18.3c2.7.2 4.4-1.3 4.7-4-2.7 0-4.5 1.4-4.7 4Z"/></svg>';
const fish = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.8 12c2.2-3.6 5.2-5.4 8.7-5.4 3 0 5.4 1.7 7 4l2.7-2.4v7.6l-2.7-2.4c-1.6 2.3-4 4-7 4-3.5 0-6.5-1.8-8.7-5.4Z"/><path d="M7.7 11.2v.1"/></svg>';
const SIGN: Partial<Record<MicroKey, string>> = {
  vitA: 'A', thiamin: 'B1', riboflavin: 'B2', niacin: 'B3', vitB6: 'B6', folate: 'B9', vitB12: 'B12', vitC: 'C', vitD: 'D', vitE: 'E', vitK: 'K', omega3: fish,
  calcium: 'Ca', iron: 'Fe', magnesium: 'Mg', zinc: 'Zn', phosphorus: 'P', potassium: 'K', selenium: 'Se', fibre: wheat,
};
/** Two groups that fill their rows: twelve in fours, eight in twos. */
export const VITAMINS: MicroKey[] = ['vitA', 'thiamin', 'riboflavin', 'niacin', 'vitB6', 'folate', 'vitB12', 'vitC', 'vitD', 'vitE', 'vitK', 'omega3'];
export const MINERALS: MicroKey[] = ['calcium', 'iron', 'magnesium', 'zinc', 'phosphorus', 'potassium', 'selenium', 'fibre'];

/**
 * Every nutrient with a target, a limit or neither, and how the day stands on it. A total no food has data for is not known,
 * never "0, maybe more"; one that is partly estimated from similar foods says "about" (src/estimate.ts).
 */
export function microList(tot: NVec, gaps: ReadonlySet<NKey> = new Set(), est: ReadonlySet<NKey> = new Set()): Micro[] {
  const p = S.profile;
  if (!p) return [];
  return microTargets(p, S.targets).map((m): Micro => {
    const x = microAmount(tot, m.key),
      { label: name, unit } = META[m.key],
      gap = hasGap(gaps, m.key),
      guess = !gap && (m.key === 'omega3' ? est.has('epa') || est.has('dha') : est.has(m.key));
    const one = { key: m.key, name, unit, kind: m.kind, x, target: m.v, guess, gap, part: 0 };
    if (gap && x === 0) return { ...one, state: 'unk', text: 'not known' };
    const amount = `${guess ? 'about ' : ''}${fmtAmount(x, unit)}`,
      more = gap ? MORE : '';
    if (m.kind === 'info') return { ...one, state: 'info', text: `${amount}&nbsp;${unit}${more}` };
    // Reached and past a limit go by the rounded numbers in the text: "2.5 of 2.5 mg" is reached.
    const part = shownAmount(x, unit) / shownAmount(m.v, unit),
      of = `${fmtAmount(m.v, unit)}&nbsp;${unit}`;
    if (m.kind === 'min') return { ...one, part, state: part >= 1 ? 'ok' : gap ? 'part' : '', text: `${amount} of&nbsp;${of}${more}` };
    // Within a tenth of a limit is near it, as Today says "close to its limit".
    return { ...one, part, state: part > 1 ? 'over' : gap ? 'part' : part >= 0.9 ? 'near' : '', text: `${amount}&nbsp;${unit}${more}, limit&nbsp;${of}` };
  });
}
export const reachedOf = (list: readonly Micro[]) => {
  const mins = list.filter((m) => m.kind === 'min');
  return { on: mins.filter((m) => m.state === 'ok').length, of: mins.length };
};
/** How much of a target, never rounded up to one that was not reached. */
const percent = (m: Micro) => (m.part > 0 && m.part < 0.01 ? 'Under&nbsp;1%' : `${Math.floor(m.part * 100 + 1e-9)}%`);
const TICK = '<svg class="mtk" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const inOrder = (list: readonly Micro[], keys: readonly MicroKey[]) => keys.flatMap((k) => list.find((m) => m.key === k) ?? []);

/**
 * A tile for each nutrient: its sign, how much the day has had, and how far that is towards the target. `names`: wide ones, with the
 * name beside a sign few people know. The amount stands on the tile itself (owner, 27 December 2026: "not only says that you have
 * reached the limit, but also could say how much mg have they consumed till now"); what it is out of, only a screen reader hears here.
 */
export function microTiles(list: readonly Micro[], keys: readonly MicroKey[], names = false): string {
  const tiles = inOrder(list, keys).map((m) => {
    const id = `mt-${m.key}`,
      known = m.state !== 'unk',
      amount = known ? `<em class="num">${fmtAmount(m.x, m.unit)}&nbsp;${m.unit}</em><span class="sr"> of ${fmtAmount(m.target, m.unit)}&nbsp;${m.unit}${m.gap ? MORE : ''}, </span>` : '',
      far = `<small class="num">${!known ? 'Not known' : m.state === 'ok' ? 'Reached' : percent(m)}</small>`,
      // Omega-3 has no letter, so its name stands under its fish; the other vitamins are named by their letter.
      name = `<span class="${names || m.key === 'omega3' ? 'mtn' : 'sr'}">${m.key === 'omega3' ? 'Omega-3' : m.name}</span><span class="sr">, ${m.guess ? 'about ' : ''}</span>`;
    return `<button class="mt${m.state ? ` ${m.state}` : ''}" data-act="nutr" data-k="${m.key}"><span class="mth"><b aria-hidden="true">${SIGN[m.key]}</b><span class="mtw">${name}${amount}${far}</span></span>${known ? `<span class="mbar" aria-hidden="true"><u ${twAttr(id)} style="${tw(id, 'width', `${clamp(m.part * 100, 0, 100).toFixed(1)}%`, '0%')}"></u></span>` : ''}${m.state === 'ok' ? TICK : ''}</button>`;
  });
  return `<div class="mts${names ? ' named' : ''}">${tiles.join('')}</div>`;
}
/** What to keep low: the two with a limit and how close the day is to it, and the two without one. */
export function lowTiles(list: readonly Micro[]): string {
  return `<div class="mls">${inOrder(list, ['satfat', 'sodium', 'sugar', 'cholesterol'])
    .map((m) => {
      const id = `ml-${m.key}`,
        pre = m.guess ? '<small>about </small>' : '',
        n = m.state === 'unk' ? '<small class="nonum">Not known</small>' : `${pre}${fmtAmount(m.x, m.unit)}<small> ${m.unit}</small>`;
      const bar = m.kind === 'max' ? `<i aria-hidden="true"><u ${twAttr(id)} style="${tw(id, 'width', `${clamp(m.part * 100, 0, 100).toFixed(1)}%`, '0%')}"></u></i>` : '';
      const foot = [m.gap && m.state !== 'unk' ? 'Maybe more' : '', m.kind === 'max' ? `${m.gap && m.state !== 'unk' ? 'limit' : 'Limit'}&nbsp;${fmtAmount(m.target, m.unit)}&nbsp;${m.unit}` : ''].filter(Boolean).join(', ') || 'No limit set';
      return `<button class="ml${m.state ? ` ${m.state}` : ''}" data-act="nutr" data-k="${m.key}"><span>${m.name}</span><b class="num">${n}</b>${bar}<small>${foot}</small></button>`;
    })
    .join('')}</div>`;
}

/**
 * The dial: a petal for each of the twenty, as long as the day has come with it, bright once it is reached. The same drawing small
 * on Today (`id` tells the two apart). Silent for a screen reader, because the words beside it say the same.
 */
export function microDial(list: readonly Micro[], id: string): string {
  const ms = inOrder(list, [...VITAMINS, ...MINERALS]),
    f = (x: number) => x.toFixed(2);
  const petals = ms.map((m, i) => {
    const a = ((i * 360) / ms.length - 90) * (Math.PI / 180),
      at = (r: number) => `${f(50 + r * Math.cos(a))} ${f(50 + r * Math.sin(a))}`,
      d = `M${at(23)}L${at(46)}`,
      k = `${id}-${m.key}`,
      part = clamp(m.part, 0, 1);
    return `<path d="${d}"/>${part > 0.02 ? `<path class="v${m.state === 'ok' ? ' ok' : ''}" d="${d}" pathLength="100" ${twAttr(k)} style="${tw(k, 'stroke-dashoffset', (100 - part * 100).toFixed(1), '100')}"/>` : ''}`;
  });
  return `<svg class="mdial" viewBox="0 0 100 100" aria-hidden="true">${petals.join('')}</svg>`;
}

/** What "about", "maybe more" and "not known" mean, only those that are on screen. */
export function microNote(list: readonly Micro[]): string {
  const some = (f: (m: Micro) => boolean) => list.some(f),
    more = some((m) => m.gap && m.state !== 'unk');
  return [
    'Targets: the official ones for India (ICMR-NIN, 2020), for your age and sex.',
    ...(more ? ['Maybe more: for some foods this is not known.'] : []),
    ...(some((m) => m.guess) ? ['About: partly estimated from a similar food.'] : []),
    ...(some((m) => m.state === 'unk') ? ['Not known: no food here has a number for it.'] : []),
    ...(more ? ['Not known for Indian dishes: omega-3, sugar and vitamin B12.'] : []),
  ].join('<br>');
}
