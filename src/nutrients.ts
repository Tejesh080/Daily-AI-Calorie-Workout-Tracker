import { fmt } from './util';

// Nutrient keys match the column order in public/foods.json (see scripts/build_foods.py).
export const NKEYS = [
  'kcal', 'protein', 'carbs', 'fat', 'satfat', 'sugar', 'fibre', 'sodium', 'potassium', 'calcium',
  'iron', 'magnesium', 'zinc', 'phosphorus', 'selenium', 'vitA', 'vitC', 'vitD', 'vitE', 'vitK',
  'thiamin', 'riboflavin', 'niacin', 'vitB6', 'folate', 'vitB12', 'cholesterol', 'epa', 'dha',
] as const;
export type NKey = (typeof NKEYS)[number];
/** Values for one amount of food, in NKEYS order. null = no data. */
export type NVec = (number | null)[];
export const I = Object.fromEntries(NKEYS.map((k, i) => [k, i])) as Record<NKey, number>;

export const META: Record<NKey | 'omega3', { label: string; unit: string }> = {
  kcal: { label: 'Energy', unit: 'kcal' }, protein: { label: 'Protein', unit: 'g' }, carbs: { label: 'Carbs', unit: 'g' },
  fat: { label: 'Fat', unit: 'g' }, satfat: { label: 'Saturated fat', unit: 'g' }, sugar: { label: 'Sugar', unit: 'g' },
  fibre: { label: 'Fibre', unit: 'g' }, sodium: { label: 'Sodium', unit: 'mg' }, potassium: { label: 'Potassium', unit: 'mg' },
  calcium: { label: 'Calcium', unit: 'mg' }, iron: { label: 'Iron', unit: 'mg' }, magnesium: { label: 'Magnesium', unit: 'mg' },
  zinc: { label: 'Zinc', unit: 'mg' }, phosphorus: { label: 'Phosphorus', unit: 'mg' }, selenium: { label: 'Selenium', unit: 'µg' },
  vitA: { label: 'Vitamin A', unit: 'µg' }, vitC: { label: 'Vitamin C', unit: 'mg' }, vitD: { label: 'Vitamin D', unit: 'µg' },
  vitE: { label: 'Vitamin E', unit: 'mg' }, vitK: { label: 'Vitamin K', unit: 'µg' }, thiamin: { label: 'Vitamin B1', unit: 'mg' },
  riboflavin: { label: 'Vitamin B2', unit: 'mg' }, niacin: { label: 'Vitamin B3', unit: 'mg' }, vitB6: { label: 'Vitamin B6', unit: 'mg' },
  folate: { label: 'Folate', unit: 'µg' }, vitB12: { label: 'Vitamin B12', unit: 'µg' }, cholesterol: { label: 'Cholesterol', unit: 'mg' },
  epa: { label: 'EPA', unit: 'g' }, dha: { label: 'DHA', unit: 'g' }, omega3: { label: 'Omega-3 (EPA and DHA)', unit: 'mg' },
};

export const zero = (): NVec => NKEYS.map(() => 0);
export function add(a: NVec, b: NVec): NVec {
  return a.map((x, i) => (x == null && b[i] == null ? null : (x ?? 0) + (b[i] ?? 0)));
}
/** The numbers of one food with its calories in whole ones, as its line says them: a sum of lines is then the sum on screen. */
export const wholeKcal = (v: NVec): NVec => (v[0] == null ? v : [Math.round(v[0]), ...v.slice(1)]);
export function scale(v: NVec, f: number): NVec {
  return v.map((x) => (x == null ? null : x * f));
}
export const val = (v: NVec, k: NKey) => v[I[k]] ?? 0;

/**
 * What is wrong with the protein, carbs and fat typed for a food, or ''. They cannot weigh more than the food (`grams`,
 * where that is known), nor hold far more energy than its calories. Far more, because fibre and the sweeteners in carbs
 * hold less than carbs do: every food of the database passes (tests/foodnumbers.test.ts).
 */
export function macroIssue(v: NVec, grams: number | null = null): string {
  const p = val(v, 'protein'),
    c = val(v, 'carbs'),
    f = val(v, 'fat'),
    energy = 4 * p + 4 * c + 9 * f;
  if (grams && p + c + f > grams * 1.05 + 1) return 'Protein, carbs and fat weigh more than the food itself. Check the numbers.';
  if (energy > 2 * (v[I.kcal] ?? 10_000) + 400) return `That much protein, carbs and fat comes to about ${fmt(energy)} calories. Check the numbers.`;
  // Neither protein nor fat has a kind without energy, so they are held to it more closely: 90 g of protein in 100 calories.
  if (4 * p + 9 * f > 1.25 * (v[I.kcal] ?? 10_000) + 50) return `That much protein and fat comes to about ${fmt(4 * p + 9 * f)} calories. Check the numbers.`;
  return '';
}

/**
 * Nutrients whose total is only a lower bound: some item has no value for them (null),
 * or lists them in x as only partly known. Totals still add up every known value.
 */
export function nutrientGaps(items: readonly { v: NVec; x?: readonly NKey[] }[]): Set<NKey> {
  const gaps = new Set<NKey>();
  for (const it of items) {
    NKEYS.forEach((k, i) => {
      if (it.v[i] == null) gaps.add(k);
    });
    it.x?.forEach((k) => gaps.add(k));
  }
  return gaps;
}
export const hasGap = (gaps: ReadonlySet<NKey>, key: NKey | 'omega3') =>
  key === 'omega3' ? gaps.has('epa') || gaps.has('dha') : gaps.has(key);
export const omega3mg = (v: NVec) => (val(v, 'epa') + val(v, 'dha')) * 1000;

export type Sex = 'm' | 'f';
export type Diet = 'veg' | 'egg' | 'nonveg' | 'jain';
export const DIETS: { v: Diet; label: string }[] = [
  { v: 'veg', label: 'Veg' },
  { v: 'egg', label: 'Veg + egg' },
  { v: 'nonveg', label: 'Non-veg' },
  { v: 'jain', label: 'Jain' },
];
export interface Profile {
  sex: Sex;
  age: number;
  heightCm: number;
  startKg: number;
  goalKg: number;
  activity: number; // multiplier
  pace: number; // kg per week
  diet?: Diet; // missing in saves from before version 3
}
/** The user's diet, treating saves from before the diet question as non-veg (no filtering). */
export const dietOf = (p: Pick<Profile, 'diet'>): Diet => p.diet ?? 'nonveg';

/**
 * How active someone is, asked as "Your normal week". No two answers overlap (three workouts used to fit two of them),
 * and someone who is on their feet all day without any exercise has one too.
 */
export const ACTIVITY = [
  { v: 1.2, label: 'Mostly sitting, little exercise' },
  { v: 1.375, label: 'On your feet, or 1 or 2 workouts' },
  { v: 1.55, label: '3 to 5 workouts' },
  { v: 1.725, label: '6 or 7 hard workouts' },
];
export const PACES = [0.25, 0.5, 0.75, 1];

/** Mifflin-St Jeor resting energy */
export const bmr = (p: Pick<Profile, 'sex' | 'age' | 'heightCm'>, kg: number) =>
  10 * kg + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'm' ? 5 : -161);

export interface Targets { kcal: number; protein: number; carbs: number; fat: number; fibre: number; custom?: boolean }

/** Daily targets for steady fat loss: ~7,700 kcal per kg, protein 2 g per kg of goal weight, fat 25% of energy. */
/** Lowest daily energy the app will ever suggest or accept, for safety. */
export const kcalFloor = (sex: Sex) => (sex === 'm' ? 1500 : 1200);

type MaybeTargets = Record<'kcal' | 'protein' | 'carbs' | 'fat' | 'fibre', number | null>;
/**
 * The least and the most a typed target can be, for the check and for the boxes. The most is what the app itself works
 * out for the largest person it takes (300 kg, 230 cm), so only a slip is refused. Calories start at kcalFloor().
 */
export const TARGET_RANGE = { kcal: [1200, 8000], protein: [30, 600], carbs: [0, 1200], fat: [20, 300], fibre: [10, 80] } as const;
const TARGET_NAME = { kcal: 'Calories', protein: 'Protein', carbs: 'Carbs', fat: 'Fat', fibre: 'Fibre' } as const;
/** Validates targets typed in by the user. Returns a message to show, or null when they are fine. */
export function checkCustomTargets(t: MaybeTargets, sex: Sex): string | null {
  for (const k of Object.keys(TARGET_RANGE) as (keyof MaybeTargets)[]) {
    const label = TARGET_NAME[k],
      [least, hi] = TARGET_RANGE[k],
      lo = k === 'kcal' ? kcalFloor(sex) : least,
      v = t[k];
    if (v == null || !Number.isFinite(v)) return `Enter a number for ${label.toLowerCase()}`;
    if (v < lo || v > hi) {
      return k === 'kcal' && v < lo
        ? `For safety, your target can’t go below ${fmt(lo)} calories a day`
        : `${label} must be between ${fmt(lo)} and ${fmt(hi)}`;
    }
  }
  return null;
}

/** Grams of protein for each kg of the goal weight: for someone who trains with weights or at home, and for someone who walks. */
export const PROTEIN_KG = { train: 1.6, walk: 1.2 } as const;
/** The day's protein is never more than this share of its calories. */
const PROTEIN_SHARE = 0.3;
/** ICMR-NIN 2020: what a grown man and woman of the reference weight (65 and 55 kg) need a day. Never less than this. */
const PROTEIN_LEAST = { m: 54, f: 46 } as const;
/**
 * Grams of protein a day. While losing weight, 1.2 to 1.6 g for each kg keeps muscle (reviews of weight loss with more
 * protein; 0.83 g is what everybody needs). It was 2 g for everyone until 27 December 2026: 130 g for a goal of 65 kg, 43%
 * of 1,200 calories, which no day of ordinary Indian food reaches, so the app said "not enough" every day.
 */
export function proteinTarget(p: Pick<Profile, 'sex' | 'goalKg' | 'startKg'>, kcal: number, train: boolean): number {
  const want = (train ? PROTEIN_KG.train : PROTEIN_KG.walk) * Math.min(p.goalKg, p.startKg);
  return Math.round(Math.max(PROTEIN_LEAST[p.sex], Math.min(want, (PROTEIN_SHARE * kcal) / 4)));
}
/** The same calories with another amount of protein: fat stays, carbs fill the rest. */
export const withProtein = (T: Targets, protein: number): Targets => ({ ...T, protein, carbs: Math.max(0, Math.round((T.kcal - protein * 4 - T.fat * 9) / 4)) });

/** `train`: they do workouts, at home or in a gym, which asks for more protein than walking. */
export function calcTargets(p: Profile, train: boolean): Targets & { bmr: number; tdee: number } {
  const b = bmr(p, p.startKg);
  const tdee = b * p.activity;
  const floor = kcalFloor(p.sex);
  const kcal = Math.max(floor, Math.round((tdee - (p.pace * 7700) / 7) / 10) * 10);
  const protein = proteinTarget(p, kcal, train);
  const fat = Math.round((kcal * 0.25) / 9);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { kcal, protein, carbs, fat, fibre: p.sex === 'm' ? 30 : 25, bmr: Math.round(b), tdee: Math.round(tdee) };
}

/** Kg a week lost eating `kcal` a day: what the body burns at the profile's weight less `kcal`, at about 7,700 kcal per kg. Never below 0. */
export const expectedLoss = (p: Profile, kcal: number) => Math.max(0, ((bmr(p, p.startKg) * p.activity - kcal) * 7) / 7700);

/**
 * When the calorie floor keeps `kcal` from giving the pace asked for, the kg a week it gives instead, to the nearest
 * 0.05, or 0 when that is under 0.05. null when the pace stands (within 0.05 kg).
 */
export function slowAtFloor(p: Profile, kcal: number): number | null {
  if (kcal !== kcalFloor(p.sex)) return null;
  const kg = expectedLoss(p, kcal);
  if (kg >= p.pace - 0.05) return null;
  return kg < 0.05 ? 0 : Math.round(kg * 20) / 20;
}

/** Targets as kept in the state when they come from the profile: calcTargets() without its workings. */
export function calculatedTargets(p: Profile, train: boolean): Targets {
  const { kcal, protein, carbs, fat, fibre } = calcTargets(p, train);
  return { kcal, protein, carbs, fat, fibre };
}

/**
 * The targets to use once the profile is saved. The person's own (typed in, say from a dietitian, or changed at
 * a weekly check-in) are kept; only calculated targets follow the profile. Own calories under the floor for the
 * sex now in the profile are never kept.
 */
export function profileTargets(prev: Targets, p: Profile, train: boolean): Targets {
  return prev.custom && prev.kcal >= kcalFloor(p.sex) ? prev : calculatedTargets(p, train);
}

export interface MicroTarget { key: NKey | 'omega3'; v: number; kind: 'min' | 'max' | 'info' }

/**
 * Daily targets for Indian adults from ICMR-NIN 2020 (Nutrient Requirements for Indians, RDA and EAR).
 * ICMR-NIN gives no figure in its summary for fibre, potassium, selenium, vitamins E and K or omega-3, so those
 * keep general adult values (NHMRC adequate intakes). Phosphorus is set equal to calcium, as ICMR-NIN advises.
 * Calcium rises to 1200 mg for women from 50 (ICMR-NIN's post-menopausal figure). Sodium follows the
 * ICMR-NIN and WHO advice of under 5 g salt a day; saturated fat is capped at 10% of energy. Fibre is the person's
 * own target, which is 30 g (men) or 25 g (women) until they set another.
 */
export function microTargets(p: Pick<Profile, 'sex' | 'age'>, T: Pick<Targets, 'kcal' | 'fibre'>): MicroTarget[] {
  const m = p.sex === 'm';
  const a = p.age;
  const calcium = !m && a >= 50 ? 1200 : 1000;
  const t: [NKey | 'omega3', number, MicroTarget['kind']][] = [
    ['fibre', T.fibre || (m ? 30 : 25), 'min'],
    ['potassium', m ? 3800 : 2800, 'min'],
    ['calcium', calcium, 'min'],
    ['iron', m ? 19 : 29, 'min'],
    ['magnesium', m ? 440 : 370, 'min'],
    ['zinc', m ? 17 : 13, 'min'],
    ['phosphorus', calcium, 'min'],
    ['selenium', m ? 70 : 60, 'min'],
    ['vitA', m ? 1000 : 840, 'min'],
    ['vitC', m ? 80 : 65, 'min'],
    ['vitD', 15, 'min'],
    ['vitE', m ? 10 : 7, 'min'],
    ['vitK', m ? 70 : 60, 'min'],
    ['thiamin', m ? 1.8 : 1.7, 'min'],
    ['riboflavin', m ? 2.5 : 2.4, 'min'],
    ['niacin', m ? 18 : 14, 'min'],
    ['vitB6', m ? 2.4 : 1.9, 'min'],
    ['folate', m ? 300 : 220, 'min'],
    ['vitB12', 2.2, 'min'],
    ['omega3', m ? 160 : 90, 'min'],
    ['sodium', 2000, 'max'],
    ['satfat', Math.round((T.kcal * 0.1) / 9), 'max'],
    ['sugar', 0, 'info'],
    ['cholesterol', 0, 'info'],
  ];
  return t.map(([key, v, kind]) => ({ key, v, kind }));
}

export function microAmount(v: NVec, key: NKey | 'omega3') {
  return key === 'omega3' ? omega3mg(v) : val(v, key);
}

/** An amount as shown: whole numbers from 10 up, with thousands grouped whatever the unit ("1,026 µg" like "1,794 mg"). */
export function fmtAmount(x: number, unit: string) {
  if (x === 0) return '0';
  if (unit === 'kcal' || x >= 100) return Math.round(x).toLocaleString('en-IN');
  if (x >= 10) return x.toFixed(0);
  if (x >= 1) return x.toFixed(1);
  return x.toFixed(2);
}
/**
 * The number fmtAmount() shows for an amount. "At target" and "past the limit" are decided from this, never from
 * the amount before rounding, so a row that reads "2.5 / 2.5 mg" counts as reached.
 */
export const shownAmount = (x: number, unit: string) => Number(fmtAmount(x, unit).replace(/,/g, ''));
