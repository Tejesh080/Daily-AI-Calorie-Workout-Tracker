import type { State } from './state';

const CM_PER_IN = 2.54;
const r1 = (n: number) => Math.round(n * 10) / 10;

/** Centimetres for a height in feet and inches, to 0.1 cm. */
export const ftInToCm = (ft: number, inch: number) => r1((ft * 12 + inch) * CM_PER_IN);

/** Feet and inches (inches to 0.1) for a height in centimetres; a round-up to 12 in carries into the feet. */
export function cmToFtIn(cm: number): { ft: number; inch: number } | null {
  if (!(cm > 0) || !Number.isFinite(cm)) return null;
  let ft = Math.floor(cm / CM_PER_IN / 12);
  let inch = r1(cm / CM_PER_IN - ft * 12);
  if (inch >= 12) {
    ft += 1;
    inch = 0;
  }
  return { ft, inch };
}

/** What the hidden cm box holds for the ft and in boxes: '' until they make a height. A blank in box counts as 0. */
export function cmFromBoxes(ft: string, inch: string): string {
  const f = ft.trim() === '' ? NaN : Number(ft);
  const i = inch.trim() === '' ? 0 : Number(inch);
  if (!Number.isFinite(f) || !Number.isFinite(i) || f < 0 || i < 0 || i >= 12) return '';
  return String(ftInToCm(f, i));
}

/** The height unit a phone shows; cm until the person switches. */
export const heightUnit = (p: State['prefs'] | undefined): 'cm' | 'ftin' => (p?.heightUnit === 'ftin' ? 'ftin' : 'cm');
