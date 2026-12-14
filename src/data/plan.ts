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
 * Sunday prep, one list for each week of the 28-day plan (week 1 first), written for that week's meals: how much to
 * soak, cook, marinate or set as curd, in grams, kilograms, litres or dozens. Dry weights are for pulses. Each line
 * stays short enough to tick on a phone. `tests/plans.test.ts` checks every line carries a quantity.
 */
export const INDIAN_PREP: Record<Diet, string[][]> = {
  veg: [
    [
      'Hang 7 kg curd overnight for 3.5 kg hung curd',
      'Boil 300 g dal, 70 g lobia, 70 g matki',
      'Sprout 150 g whole moong for chaat and salads',
      'Cube 360 g paneer and 400 g tofu',
      'Stock 100 g soya for Tuesday and Saturday',
    ],
    [
      'Hang 6 kg curd overnight for 3 kg hung curd',
      'Cook 320 g dal and 300 g whole moong',
      'Soak 80 g rajma overnight, boil with 50 g lobia',
      'Cube 370 g paneer and 370 g tofu',
      'Stock 200 g soya for Wednesday and Sunday',
    ],
    [
      'Hang 8 kg curd overnight for 3.8 kg hung curd',
      'Cook 450 g dal and 240 g whole moong',
      'Boil 80 g chana, 80 g lobia, 80 g matki',
      'Cube 250 g paneer and 350 g tofu',
      'Stock 140 g soya for Monday and Friday',
    ],
    [
      'Hang 9 kg curd overnight for 4.3 kg hung curd',
      'Cook 200 g dal and 50 g toor dal',
      'Soak 140 g lobia, 70 g chana, 50 g rajma',
      'Cube 550 g paneer and 350 g tofu',
      'Stock 120 g soya for Thursday and Saturday',
    ],
  ],
  egg: [
    [
      'Boil 4 dozen eggs, whole and for whites',
      'Hang 4.5 kg curd overnight for 2.2 kg hung curd',
      'Cook 420 g dal, 80 g chana, 55 g rajma',
      'Cube 330 g paneer and 130 g tofu',
      'Stock 110 g soya for Saturday',
    ],
    [
      'Boil 3 dozen eggs for breakfasts and snacks',
      'Hang 5.5 kg curd overnight for 2.7 kg hung curd',
      'Cook 520 g dal, 200 g moong, 70 g toor',
      'Soak 55 g rajma, 60 g chana, 50 g lobia',
      'Cube 180 g tofu and 70 g paneer',
    ],
    [
      'Boil 3 dozen eggs for breakfasts and snacks',
      'Hang 5 kg curd overnight for 2.6 kg hung curd',
      'Cook 490 g dal, 170 g moong, 100 g lobia',
      'Cube 200 g tofu and 180 g paneer',
      'Stock 110 g soya for Thursday',
    ],
    [
      'Boil 2.5 dozen eggs for breakfasts and snacks',
      'Hang 7 kg curd overnight for 3.5 kg hung curd',
      'Cook 410 g dal, 210 g moong, 50 g toor',
      'Cube 220 g paneer and 150 g tofu',
      'Stock 40 g soya for Wednesday',
    ],
  ],
  nonveg: [
    [
      'Marinate 1 kg chicken in curd, turmeric and lemon',
      'Boil 3 dozen eggs for breakfasts and snacks',
      'Portion 800 g fish and freeze half',
      'Hang 2.2 kg curd overnight for 1.1 kg hung curd',
      'Cook 80 g dal and 75 g rajma',
    ],
    [
      'Marinate 800 g chicken in curd and spices',
      'Portion 1.2 kg fish and freeze half',
      'Boil 2 dozen eggs for breakfasts and snacks',
      'Cook 430 g dal, 75 g moong, 60 g toor',
      'Hang 4.2 kg curd overnight for 2.1 kg hung curd',
    ],
    [
      'Marinate 650 g chicken in lemon, turmeric and curd',
      'Portion 1.3 kg fish and freeze half',
      'Boil 2 dozen eggs for breakfasts and snacks',
      'Cook 380 g dal, 100 g moong, 60 g toor',
      'Soak 80 g rajma overnight, then pressure-cook',
    ],
    [
      'Marinate 800 g chicken in curd and lemon',
      'Portion 900 g fish and freeze half',
      'Boil 2 dozen eggs for breakfasts and snacks',
      'Cook 420 g dal, 200 g moong, 55 g toor',
      'Hang 3.5 kg curd overnight for 1.7 kg hung curd',
    ],
  ],
  jain: [
    [
      'Hang 6.5 kg curd overnight for 3.1 kg hung curd',
      'Cook 420 g dal and 55 g whole moong',
      'Boil 110 g chana and 70 g rajma',
      'Cube 650 g paneer and 200 g tofu',
      'Stock 280 g soya for Wednesday and Sunday',
    ],
    [
      'Hang 7 kg curd overnight for 3.4 kg hung curd',
      'Cook 240 g dal and 170 g toor dal',
      'Soak 100 g lobia, 90 g matki, 80 g rajma',
      'Cube 690 g paneer and 200 g tofu',
      'Stock 190 g soya for Tuesday and Saturday',
    ],
    [
      'Hang 7 kg curd overnight for 3.5 kg hung curd',
      'Cook 270 g dal and 150 g moong',
      'Boil 85 g chana, 80 g matki, 80 g rajma',
      'Cube 620 g paneer and 200 g tofu',
      'Stock 250 g soya for Monday and Thursday',
    ],
    [
      'Hang 6.5 kg curd overnight for 3.3 kg hung curd',
      'Cook 200 g dal and 210 g toor dal',
      'Soak 80 g lobia, 80 g matki, 70 g rajma',
      'Cube 610 g paneer and 170 g tofu',
      'Stock 310 g soya for Wednesday and Friday',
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
