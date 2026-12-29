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
    // A number never parts from its unit at the end of a line.
    const text = (kg: number) => plateText(kg).replace(/\u00a0/g, ' ');
    expect(plateText(100)).toBe('Each side: 25 + 15\u00a0kg, on a 20\u00a0kg\u00a0bar');
    expect(text(100)).toBe('Each side: 25 + 15 kg, on a 20 kg bar');
    expect(text(20)).toBe('Just the 20 kg bar');
    expect(text(61)).toBe('Each side: 20 kg, on a 20 kg bar, 1 kg short of 61');
    expect(text(21)).toBe('Just the 20 kg bar, 1 kg short of 21');
    expect(text(15)).toBe('Less than the 20 kg bar');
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
    // A weight stays with its reps: in the larger letters of 24 December a line ended in "50 ×", with the 2 alone on the next.
    expect(warmupText(100)).toBe('Warm up: 20\u00a0kg\u00a0×\u00a010, 40\u00a0×\u00a05, 60\u00a0×\u00a03, 80\u00a0×\u00a02');
    expect(warmupText(30)).toBe('');
  });
});
