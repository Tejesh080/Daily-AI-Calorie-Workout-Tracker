import { describe, expect, it } from 'vitest';
import { isBarbell, plateText, plates, warmupText, warmups } from '../src/plates';

describe('plate maths', () => {
  it('splits the weight over the bar into plates for each side, biggest first', () => {
    expect(plates(100)).toEqual({ side: [25, 15], left: 0 });
    expect(plates(62.5)).toEqual({ side: [20, 1.25], left: 0 });
    expect(plates(20)).toEqual({ side: [], left: 0 });
  });
  it('says what cannot be made with the plates', () => {
    expect(plates(61)).toEqual({ side: [20], left: 1 });
  });
  it('gives nothing for less than the bar', () => {
    expect(plates(15)).toBeNull();
  });
  it('writes the line shown under the exercise', () => {
    expect(plateText(100)).toBe('Plates each side: 25 + 15 (20 kg bar)');
    expect(plateText(20)).toBe('Just the bar');
    expect(plateText(61)).toBe('Plates each side: 20 (20 kg bar), plus 1 kg the plates can’t make');
    expect(plateText(21)).toBe('Just the bar, plus 1 kg the plates can’t make');
    expect(plateText(15)).toBe('Less than the 20 kg bar');
  });
  it('knows which exercises use a barbell', () => {
    expect(isBarbell('bench', 'Barbell bench press')).toBe(true);
    expect(isBarbell('deadlift', 'Deadlift')).toBe(true);
    expect(isBarbell('curl', 'Dumbbell biceps curl')).toBe(false);
    expect(isBarbell('c-1', 'My barbell shrug')).toBe(true);
  });
});

describe('warm-up sets', () => {
  it('ramps from the empty bar to about 80% of the working weight in 2.5 kg steps', () => {
    expect(warmups(100)).toEqual([[20, 10], [40, 5], [60, 3], [80, 2]]);
    expect(warmups(62.5)).toEqual([[20, 10], [25, 5], [37.5, 3], [50, 2]]);
  });
  it('drops steps that round to the same weight or below the bar', () => {
    expect(warmups(40)).toEqual([[20, 10], [25, 3], [32.5, 2]]);
  });
  it('gives none for light working weights', () => {
    expect(warmups(30)).toEqual([]);
    expect(warmups(0)).toEqual([]);
  });
  it('writes the line shown before the first set', () => {
    expect(warmupText(100)).toBe('Warm up: 20 kg × 10, 40 × 5, 60 × 3, 80 × 2');
    expect(warmupText(30)).toBe('');
  });
});
