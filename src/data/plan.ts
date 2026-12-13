import raw from './plan.json';
import { NKEYS, scale, val, type Diet, type NKey, type NVec } from '../nutrients';
import { fmt, sum, type Currency } from '../util';

export interface PlanMeal {
  name: string;
  text: string;
  items: [number | string, number][];
  v: NVec;
  /** Nutrients that some items in this meal have no data for; v holds the known part. */
  x?: NKey[];
}
export interface PlanFood {
  l: string;
  v: NVec;
  u?: [number, string, string];
  s?: 1;
  r?: 'rice' | 'dal' | 'roti';
  m?: number; // minimum serving grams (100 g for dal, khichdi and curry main dishes)
}

/** Legacy Adelaide starter plan (7 days, Monday first x 4 meals), kept for the Australian launch (see AU_PLAN). */
export const PLAN = raw.days as unknown as PlanMeal[][];

/** Base daily calories for the Indian meal plans before scaling to a user's target. */
export const INDIAN_BASE_KCAL = 2000;

/** Four Indian plans of 28 days (four weeks, Monday first) x 4 meals (~2000 kcal/day base), one per diet. */
export const INDIAN_PLANS = raw.plans as unknown as Record<Diet, PlanMeal[][]>;

/** Per-100 g nutrient vectors and serving metadata for every food used in the Indian plans. */
export const PLAN_FOODS = (raw as unknown as { foods?: Record<string, PlanFood> }).foods ?? {};

const NUTRIENT_COUNT = raw.n.length;

/**
 * The Adelaide plan and prep list are kept for the Australian launch. Until then the plan follows the diet
 * whatever the currency: choosing Australian dollars changes prices only.
 */
export const AU_PLAN = false;

/** Whether this currency gets the Adelaide plan (needs AU_PLAN on; `au` is a parameter so tests can switch it). */
const adelaide = (currency: Currency, au: boolean): boolean => au && currency === 'AUD';

/** Pick the plan for the user's diet: 28 days, or the 7-day Adelaide plan for AUD once AU_PLAN is on. */
export function planFor(diet: Diet, currency: Currency = 'INR', au: boolean = AU_PLAN): PlanMeal[][] {
  return adelaide(currency, au) ? PLAN : INDIAN_PLANS[diet];
}

/** Whether a plan is scaled to the calorie target: the Indian plans are, the dollar plan is a fixed week. */
export const scalesToTarget = (currency: Currency = 'INR', au: boolean = AU_PLAN): boolean => !adelaide(currency, au);

/** Calorie scale factor for one day of a plan (always 1 for the dollar plan). */
export function planFactorFor(dayMeals: PlanMeal[], targetKcal: number, currency: Currency = 'INR', au: boolean = AU_PLAN): number {
  if (!scalesToTarget(currency, au)) return 1;
  const dayKcal = sum(dayMeals, (m) => val(m.v, 'kcal'));
  return dayKcal > 0 ? targetKcal / dayKcal : 1;
}

/** The meal plan screen's subtitle; it only says the plan is scaled when it is. */
export function planSubtitle(targetKcal: number, currency: Currency = 'INR', au: boolean = AU_PLAN): string {
  return scalesToTarget(currency, au) ? `Scaled to ${fmt(targetKcal)} kcal a day` : 'A week of meal ideas';
}

/** Round a scaled item gram amount to a practical serving (whole countable unit or nearest 10 g, keeping main dishes >= 100 g). */
export function roundItemGrams(id: number | string, rawGrams: number): number {
  const f = PLAN_FOODS[String(id)];
  if (!f) return Math.max(1, Math.round(rawGrams));
  if (f.u) {
    const unitG = f.u[0];
    return Math.max(1, Math.round(rawGrams / unitG)) * unitG;
  }
  return Math.max(f.m ?? 10, Math.round(rawGrams / 10) * 10);
}

/**
 * Recalculate nutrients for a list of Indian plan items from per-100 g values.
 * A nutrient no item has data for stays null (unknown); otherwise it is the sum of the known values.
 */
export function mealNutrients(items: [number | string, number][]): NVec {
  const tot: NVec = new Array<number | null>(NUTRIENT_COUNT).fill(null);
  for (const [id, g] of items) {
    const f = PLAN_FOODS[String(id)];
    if (!f) continue;
    for (let j = 0; j < NUTRIENT_COUNT; j++) {
      const x = f.v[j];
      if (x != null) tot[j] = (tot[j] ?? 0) + (x * g) / 100;
    }
  }
  return tot.map((x) => (x == null ? null : x === 0 ? 0 : Number(x.toPrecision(4))));
}

/** Nutrients that at least one item in the meal has no data for. */
export function mealGaps(items: [number | string, number][]): NKey[] {
  return NKEYS.filter((_k, j) => items.some(([id]) => PLAN_FOODS[String(id)]?.v[j] == null));
}

/** Nutrients and gap list for rounded plan items, as stored on a PlanMeal. */
function planNutrients(items: [number | string, number][]): Pick<PlanMeal, 'v' | 'x'> {
  const x = mealGaps(items);
  return x.length ? { v: mealNutrients(items), x } : { v: mealNutrients(items) };
}

/** Format a meal description from rounded items, showing counts for countable foods. */
export function formatMealText(items: [number | string, number][]): string {
  const pieces = items.map(([id, g]) => {
    const f = PLAN_FOODS[String(id)];
    if (!f) return `${g} g`;
    let piece: string;
    if (f.u) {
      const [unitG, sing, plur] = f.u;
      const count = Math.max(1, Math.round(g / unitG));
      piece = `${count} ${count === 1 ? sing : plur} (${g} g)`;
    } else {
      piece = `${f.l} ${g} g`;
    }
    if (f.s) piece += ' (salt to taste)';
    return piece;
  });
  if (pieces.length && pieces[0].length) {
    pieces[0] = pieces[0][0].toUpperCase() + pieces[0].slice(1);
  }
  return pieces.join(', ');
}

function hasPlanFoods(m: PlanMeal): boolean {
  return m.items.length > 0 && m.items.every(([id]) => Boolean(PLAN_FOODS[String(id)]));
}

function scaleLegacyText(text: string, factor: number): string {
  return text.replace(/(\d+(?:\.\d+)?)\s*(g|ml)\b/g, (_m, n, u) => `${Math.max(1, Math.round(Number(n) * factor))} ${u}`);
}

/**
 * Scale a planned meal by factor, rounding Indian plan items to practical servings
 * (whole rotis, eggs, egg whites, whole fruit; nearest 10 g for dal, curd, rice and sabzi,
 * with dal, khichdi and curry main dishes at least 100 g) and recalculating nutrients.
 */
export function scalePlanMeal(m: PlanMeal, factor: number): PlanMeal {
  if (!hasPlanFoods(m)) {
    if (Math.abs(factor - 1) < 1e-6) return m;
    return {
      ...m,
      text: scaleLegacyText(m.text, factor),
      items: m.items.map(([id, g]): [number | string, number] => [id, Math.max(1, Math.round(g * factor))]),
      v: scale(m.v, factor),
    };
  }
  const items = m.items.map(([id, g]): [number | string, number] => [id, roundItemGrams(id, g * factor)]);
  return {
    name: m.name,
    text: formatMealText(items),
    items,
    ...planNutrients(items),
  };
}

/**
 * Scale a full day of meals to targetKcal with practical servings, recalculated nutrients,
 * main dishes kept at >= 100 g, and rice/roti trimmed first (then dal) to stay within 5% of targetKcal.
 * The Adelaide plan (AUD with AU_PLAN on) is returned unchanged.
 */
export function scalePlanDay(dayMeals: PlanMeal[], targetKcal: number, currency: Currency = 'INR', au: boolean = AU_PLAN): PlanMeal[] {
  if (adelaide(currency, au) || !dayMeals.every(hasPlanFoods)) return dayMeals;
  const factor = planFactorFor(dayMeals, targetKcal, currency, au);
  const work = dayMeals.map((m) =>
    m.items.map(([id, g]): [number | string, number] => [id, roundItemGrams(id, g * factor)]),
  );
  const ideal = dayMeals.map((m) => m.items.map(([, g]) => g * factor));

  const dayTotals = () => {
    let kcal = 0,
      prot = 0,
      na = 0;
    for (const items of work) {
      for (const [id, g] of items) {
        const v = PLAN_FOODS[String(id)].v;
        kcal += ((v[0] ?? 0) * g) / 100;
        prot += ((v[1] ?? 0) * g) / 100;
        na += ((v[7] ?? 0) * g) / 100;
      }
    }
    return { kcal, prot, na };
  };

  type Pool = 'rice-roti' | 'staples' | 'weighed';
  const adjustPool = (pool: Pool, tolerance: number) => {
    for (let stepIdx = 0; stepIdx < 60; stepIdx++) {
      const { kcal: cur, prot: curP, na: curNa } = dayTotals();
      const diff = targetKcal - cur;
      if (Math.abs(diff) <= tolerance) break;
      const dir = diff > 0 ? 1 : -1;
      const curErr = Math.abs(diff);

      let best: { mi: number; ii: number; nextG: number; score: number } | null = null;
      for (let mi = 0; mi < work.length; mi++) {
        for (let ii = 0; ii < work[mi].length; ii++) {
          const [id, g] = work[mi][ii];
          const f = PLAN_FOODS[String(id)];
          if (pool === 'rice-roti' && f.r !== 'rice' && f.r !== 'roti') continue;
          if (pool === 'staples' && f.r !== 'rice' && f.r !== 'roti' && f.r !== 'dal') continue;
          if (pool === 'weighed' && f.u) continue;
          const step = f.u ? f.u[0] : 10;
          const dk = ((f.v[0] ?? 0) * step) / 100;
          if (dk <= 0) continue;
          const dp = ((f.v[1] ?? 0) * step) / 100;
          const dna = ((f.v[7] ?? 0) * step) / 100;
          const minG = f.u ? f.u[0] : (f.m ?? (f.r === 'rice' ? 50 : 10));
          const maxG = Math.max(Math.round((ideal[mi][ii] * 2.2) / step) * step, minG * 3);
          const nextG = g + dir * step;
          if (nextG < minG || nextG > maxG) continue;
          const nextKcal = cur + dir * dk;
          const nextErr = Math.abs(targetKcal - nextKcal);
          if (nextErr >= curErr - 0.1) continue;
          const nextProtPct = nextKcal > 0 ? ((curP + dir * dp) * 4) / nextKcal : 0;
          const nextNa = curNa + dir * dna;
          const drift = Math.abs(nextG - ideal[mi][ii]) / Math.max(ideal[mi][ii], step);
          // Trim rice or roti first; when growing, bias away from high-sodium or low-protein moves.
          const roleBias =
            dir < 0
              ? f.r === 'rice'
                ? 0
                : f.r === 'roti'
                  ? 1
                  : f.r === 'dal'
                    ? 6
                    : 10
              : f.r === 'dal'
                ? 0
                : f.r === 'rice'
                  ? 1
                  : f.r === 'roti'
                    ? 2
                    : 8;
          const protPenalty = nextProtPct < 0.25 ? 200 : 0;
          const naPenalty = nextNa > 2000 ? 150 : 0;
          const itemProtShare = dk > 0 ? (dp * 4) / dk : 0;
          const trimProtPenalty = pool === 'weighed' && dir < 0 ? itemProtShare * 30 : 0;
          const score = nextErr + drift * 25 + roleBias * 3 + protPenalty + naPenalty + trimProtPenalty;
          if (!best || score < best.score) best = { mi, ii, nextG, score };
        }
      }
      if (!best) break;
      work[best.mi][best.ii][1] = best.nextG;
    }
  };

  // Pass 1: trim rice or roti first (keeps dal, khichdi and curries hearty); when adding, allow rice/roti/dal.
  if (dayTotals().kcal > targetKcal) {
    adjustPool('rice-roti', targetKcal * 0.025);
  }
  // Pass 2: balance with rice, roti and dal (all dals/khichdis/curries stay >= 100 g).
  adjustPool('staples', targetKcal * 0.025);
  // Pass 3: fallback only if extreme calorie targets exhaust rice/roti/dal bounds.
  if (Math.abs(dayTotals().kcal - targetKcal) > targetKcal * 0.05) {
    adjustPool('weighed', targetKcal * 0.04);
  }

  return dayMeals.map((m, mi) => ({
    name: m.name,
    text: formatMealText(work[mi]),
    items: work[mi],
    ...planNutrients(work[mi]),
  }));
}

export const PREP = [
  'Tray-bake 1.05 kg chicken breast with spices and lemon',
  'Simmer 350 g red lentils for the week',
  'Shred carrots and chop baby cos into one tub',
  'Cook basa and veg on the day, from frozen',
];

/**
 * Sunday prep, one list for each week of the 28-day plan (week 1 first), written for that week's meals: what to
 * soak, cook, marinate, set as curd or chop. Each line stays short enough to tick on a phone.
 */
export const INDIAN_PREP: Record<Diet, string[][]> = {
  veg: [
    [
      'Set curd and strain half overnight for hung curd',
      'Pressure-cook a batch of rajma or chole',
      'Stock soya chunks, tofu and paneer',
      'Wash and chop palak, bhindi and cucumber',
    ],
    [
      'Soak moong dal, urad dal and lobia for the week',
      'Pressure-cook black chana, rajma and lobia in one batch',
      'Set curd and strain a tub of hung curd',
      'Sprout whole moong for chaat and salads',
      'Cube paneer and tofu, wash and cook palak',
    ],
    [
      'Soak rice and urad dal, grind idli and dosa batter',
      'Cook a pot of toor dal for sambar and rasam',
      'Boil chana for sundal, chop beans and cabbage',
      'Set curd and strain a tub of hung curd',
      'Stock soya chunks, tofu and paneer',
    ],
    [
      'Soak rajma and chole overnight, then pressure-cook',
      'Cook chana dal and moong dal, one pot each',
      'Make a masala base for kadhai paneer and palak paneer',
      'Boil soybeans and stock dry soya chunks',
      'Set curd and strain hung curd, chop salad veg',
    ],
  ],
  egg: [
    [
      'Boil a dozen eggs for breakfasts and snacks',
      'Set curd and strain a batch overnight',
      'Pressure-cook rajma or chole, stock soya chunks',
      'Wash and chop palak, cabbage and salad veg',
    ],
    [
      'Boil a dozen eggs and keep them in the fridge',
      'Make a tomato masala base for egg curry and bhurji',
      'Soak moong dal, urad dal and lobia for the week',
      'Set curd and strain a tub of hung curd',
      'Cube tofu and paneer, wash and cook palak',
    ],
    [
      'Boil a dozen eggs for breakfasts and snacks',
      'Soak rice and urad dal, grind idli and dosa batter',
      'Cook toor dal and moong dal, one pot each',
      'Make sambar base, chop beans and cabbage',
      'Set curd and strain a tub of hung curd',
    ],
    [
      'Boil eggs and make a tub of bhurji masala',
      'Soak rajma and chole overnight, then pressure-cook',
      'Cook arhar dal, moong dal and chana dal',
      'Set curd and strain hung curd, chop salad veg',
      'Stock soya chunks, tofu and paneer',
    ],
  ],
  nonveg: [
    [
      'Marinate chicken breast in curd, turmeric and lemon',
      'Boil a dozen eggs for breakfasts and snacks',
      'Set curd and strain a batch overnight',
      'Wash and chop cucumber, tomato and greens',
    ],
    [
      'Marinate chicken in curd and spices for tandoori',
      'Boil a dozen eggs for breakfasts and snacks',
      'Cook moong dal and mixed dal, one pot each',
      'Portion fish and freeze half for midweek',
      'Set curd and strain a tub of hung curd',
    ],
    [
      'Marinate chicken in lemon, turmeric and curd',
      'Make a coconut base for the fish curries',
      'Soak rice and urad dal, grind idli batter',
      'Cook a pot of toor dal for sambar',
      'Boil eggs and chop beans, cabbage and salad veg',
    ],
    [
      'Marinate chicken in curd and lemon for the week',
      'Portion fish and freeze half for midweek',
      'Boil a dozen eggs for breakfasts and snacks',
      'Pressure-cook chole and cook a pot of moong dal',
      'Set curd and strain hung curd, chop salad veg',
    ],
  ],
  jain: [
    [
      'Set curd and strain half overnight for hung curd',
      'Sprout whole moong, pressure-cook a batch of chickpeas',
      'Stock soya chunks, tofu and paneer',
      'Wash and chop bhindi, lauki, spinach and cucumber',
    ],
    [
      'Soak dhuli moong and rajma overnight',
      'Set curd and strain a tub of hung curd',
      'Pressure-cook chickpeas and boil soybeans',
      'Make khaman batter, wash bhindi and lauki',
      'Stock soya chunks, tofu and paneer',
    ],
    [
      'Soak rice and moong dal for dosa and idli batter',
      'Cook moong dal and plain dal, one pot each',
      'Boil chickpeas for sundal and sprout moong',
      'Set curd and strain a tub of hung curd',
      'Wash and chop lauki, cabbage and spinach',
    ],
    [
      'Soak rajma overnight, then pressure-cook',
      'Cook dalia and moong khichdi mix for two days',
      'Knead methi thepla dough and freeze rounds',
      'Set curd and strain a tub of hung curd',
      'Cube tofu and paneer, stock soya chunks',
    ],
  ],
};

/**
 * The prep list for a plan week (0 is week 1; a number past the last week wraps round). The Adelaide plan has
 * one list.
 */
export function prepFor(diet: Diet, currency: Currency = 'INR', week: number = 0, au: boolean = AU_PLAN): string[] {
  if (adelaide(currency, au)) return PREP;
  const lists = INDIAN_PREP[diet];
  return lists[((week % lists.length) + lists.length) % lists.length];
}
