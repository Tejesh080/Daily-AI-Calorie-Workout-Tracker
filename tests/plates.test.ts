import { describe, expect, it } from 'vitest';
import { barView, isBarbell, plateArt, plateText, plates, warmupText, warmups } from '../src/plates';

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

// Three reviewers, 23 December 2026: "20 + 1.25 (20 kg bar)" was a sum to work out in a gym. Now it is the end of the bar.
describe('the plates drawn on the bar', () => {
  const words = (h: string) => h.replace(/<i[^>]*>.*?<\/i>/g, '').replace(/<span class="sr">.*?<\/span>/g, '').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim();
  const count = (h: string) => (h.match(/<i class="pl[ "]/g) ?? []).length;
  it('has one for each plate of a side, the biggest nearest to the middle, with its weight on it', () => {
    const h = plateArt([20, 1.25]);
    expect(count(h)).toBe(2);
    expect(h).toMatch(/>20<.*>1\.25</s);
  });
  it('draws a heavier plate higher, and every one high enough for its number', () => {
    const high = [25, 20, 15, 10, 5, 2.5, 1.25].map((p) => +/--h:(\d+)px/.exec(plateArt([p]))![1]);
    expect(high).toEqual([...high].sort((a, b) => b - a));
    expect(new Set(high).size).toBe(7);
    expect(Math.min(...high)).toBeGreaterThanOrEqual(28);
    expect(Math.max(...high)).toBeLessThanOrEqual(54);
  });
  it('slides on only the plates that were not there before', () => {
    expect(plateArt([20, 2.5], [20]).match(/class="pl[^"]* new"/g)).toHaveLength(1);
    expect(plateArt([20, 20], [20]).match(/ new"/g)).toHaveLength(1); // the second of two alike
    expect(plateArt([20], [20, 2.5])).not.toContain(' new"');
    expect(plateArt([20, 1.25])).not.toContain(' new"'); // the first time it is drawn nothing moves
  });
  it('says the sum once to a screen reader, and shows words only for what the plates do not say', () => {
    const h = barView(62.5);
    expect(h).toContain('<span class="sr">Plates each side: 20 + 1.25 (20 kg bar)</span>');
    expect(h).toMatch(/<span class="bart" aria-hidden="true">/);
    expect(words(h)).toBe('On each side of the 20 kg bar');
    expect(words(barView(61))).toBe('On each side of the 20 kg bar, plus 1 kg the plates can’t make');
  });
  it('shows the empty bar when nothing goes on it, and says why', () => {
    for (const [kg, say] of [[null, 'Type a weight to see its plates'], [20, 'Just the bar'], [21, 'Just the bar, plus 1 kg the plates can’t make'], [15, 'Less than the 20 kg bar']] as const) {
      expect(count(barView(kg)), String(kg)).toBe(0);
      expect(words(barView(kg)), String(kg)).toBe(say);
      expect(barView(kg), String(kg)).toContain('class="bart"');
    }
  });
  it('goes back to words where a side has more plates than fit: 400 kg', () => {
    expect(plates(400)!.side.length).toBeGreaterThan(7);
    expect(count(barView(300))).toBe(plates(300)!.side.length);
    expect(count(barView(400))).toBe(0);
    expect(words(barView(400))).toBe(plateText(400));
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
