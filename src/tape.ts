import type { State } from './state';
import { today } from './util';

// Body measurements (`S.tape`): what a tape says, kept in centimetres by the day it was measured. Shown in centimetres or
// inches, as the person likes. Nothing here judges a number.

export const TAPE = [
  { k: 'waist', label: 'Waist', lo: 40, hi: 200 },
  { k: 'hips', label: 'Hips', lo: 50, hi: 220 },
  { k: 'chest', label: 'Chest', lo: 50, hi: 220 },
  { k: 'arm', label: 'Upper arm', lo: 15, hi: 80 },
  { k: 'thigh', label: 'Thigh', lo: 25, hi: 120 },
] as const;
export type TapePart = (typeof TAPE)[number]['k'];
export type Tape = Partial<Record<TapePart, number>>;
export type TapeUnit = 'cm' | 'in';
const CM_PER_IN = 2.54;
const r1 = (n: number) => Math.round(n * 10) / 10;

/** The unit the tape is shown in: the one chosen, else inches for who gives their height in feet. */
export const tapeUnit = (p: State['prefs']): TapeUnit => p.tape ?? (p.heightUnit === 'ftin' ? 'in' : 'cm');
export const fromCm = (cm: number, u: TapeUnit) => r1(u === 'in' ? cm / CM_PER_IN : cm);
export const toCm = (n: number, u: TapeUnit) => r1(u === 'in' ? n * CM_PER_IN : n);
/** The least and the most a part can measure, in the unit shown, to a tenth: exactly what is taken, no more and no less. */
export function tapeRange(p: { lo: number; hi: number }, u: TapeUnit): [number, number] {
  const fits = (n: number) => toCm(n, u) >= p.lo && toCm(n, u) <= p.hi,
    edge = (cm: number, out: number) => [2, 1, 0, -1, -2].map((i) => r1(fromCm(cm, u) + (i * out) / 10)).find(fits)!;
  return [edge(p.lo, -1), edge(p.hi, 1)];
}
/** Why a measurement cannot be taken, or ''. */
export function tapeIssue(k: TapePart, cm: number, u: TapeUnit): string {
  const p = TAPE.find((x) => x.k === k)!;
  return cm >= p.lo && cm <= p.hi ? '' : `Enter your ${p.label.toLowerCase()} between ${tapeRange(p, u).join(' and ')} ${u === 'in' ? 'inches' : 'cm'}`;
}

/** The measurements of a day made safe; undefined when none can be read. */
export function cleanTape(x: unknown): Tape | undefined {
  if (!x || typeof x !== 'object') return undefined;
  const out: Tape = {};
  for (const p of TAPE) {
    const n = (x as Record<string, unknown>)[p.k];
    if (typeof n === 'number' && n >= p.lo && n <= p.hi) out[p.k] = r1(n);
  }
  return Object.keys(out).length ? out : undefined;
}

/** Every measurement of one part, oldest first. One dated after today is left out: the date of the phone was wrong once. */
export const tapeOf = (tape: State['tape'], k: TapePart, to = today()): { d: string; cm: number }[] =>
  Object.entries(tape ?? {})
    .filter(([d, t]) => t[k] != null && d <= to)
    .map(([d, t]) => ({ d, cm: t[k]! }))
    .sort((a, b) => a.d.localeCompare(b.d));
