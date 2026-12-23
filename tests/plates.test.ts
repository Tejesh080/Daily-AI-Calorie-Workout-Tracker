import { describe, expect, it } from 'vitest';
import { barView, isBarbell, plateArt, plates, warmupText, warmups } from '../src/plates';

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
  it('knows which exercises use a barbell', () => {
    expect(isBarbell('bench', 'Barbell bench press')).toBe(true);
    expect(isBarbell('deadlift', 'Deadlift')).toBe(true);
    expect(isBarbell('curl', 'Dumbbell biceps curl')).toBe(false);
    expect(isBarbell('c-1', 'My barbell shrug')).toBe(true);
  });
});

// Three reviewers, 23 December 2026: "20 + 1.25 (20 kg bar)" was a sum to work out in a gym. Now the end of the bar is drawn.
// The numbers stood on the plates at first, small and on their side; a fresh reader had to turn their head.
describe('the plates drawn on the bar', () => {
  const words = (h: string) => h.replace(/<i[^>]*>.*?<\/i>/g, '').replace(/<\/b>/g, ' ').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/ {2,}/g, ' ').trim();
  const drawn = (h: string) => [...h.matchAll(/<i class="pl[^"]*" style="--h:(\d+)px;--t:(\d+)px"><\/i>/g)].map((m) => [+m[1], +m[2]]);
  it('has one for each plate of a side, the biggest nearest to the middle', () => {
    const [big, small, ...more] = drawn(plateArt([20, 1.25]));
    expect(more).toEqual([]);
    expect(big[0]).toBeGreaterThan(small[0]);
  });
  it('draws a heavier plate higher, and never thinner', () => {
    const all = [25, 20, 15, 10, 5, 2.5, 1.25].map((p) => drawn(plateArt([p]))[0]),
      high = all.map((x) => x[0]),
      thick = all.map((x) => x[1]);
    expect(high).toEqual([...high].sort((a, b) => b - a));
    expect(new Set(high).size).toBe(7);
    expect(Math.max(...high)).toBeLessThanOrEqual(54);
    expect(thick).toEqual([...thick].sort((a, b) => b - a));
  });
  it('slides on only the plates that were not there before', () => {
    expect(plateArt([20, 2.5], [20]).match(/class="pl[^"]* new"/g)).toHaveLength(1);
    expect(plateArt([20, 20], [20]).match(/ new"/g)).toHaveLength(1); // the second of two alike
    expect(plateArt([20], [20, 2.5])).not.toContain(' new"');
    expect(plateArt([20, 1.25])).not.toContain(' new"'); // the first time it is drawn nothing moves
  });
  it('says which plates go on each side beside the drawing, once, for eyes and for a screen reader', () => {
    const h = barView(62.5);
    expect(h).toContain('<b class="num">20 + 1.25&nbsp;kg</b>');
    expect(words(h)).toBe('20 + 1.25 kg on each side of the 20 kg bar');
    expect(h).toMatch(/<span class="bart" aria-hidden="true">/);
    expect(h).not.toContain('class="sr"');
    expect(words(barView(100))).toBe('25 + 15 kg on each side of the 20 kg bar');
  });
  it('says what the plates make where they cannot make the weight', () => {
    expect(words(barView(61))).toBe('20 kg on each side makes 60 kg, not 61');
    expect(words(barView(61.25))).toBe('20 kg on each side makes 60 kg, not 61.25');
    // Typing 62.5 passes 62: the words for it are no longer than the others by more than a word, or the box being typed in jumps.
    expect(words(barView(62)).length - words(barView(62.5)).length).toBeLessThanOrEqual(2);
    expect(words(barView(21))).toBe('Just the bar It weighs 20 kg, not 21');
  });
  it('shows the empty bar when nothing goes on it, and says why', () => {
    for (const [kg, say] of [[null, 'Type a weight to see its plates'], [20, 'Just the bar It weighs 20 kg'], [15, 'Less than the 20 kg bar']] as const) {
      expect(drawn(barView(kg)), String(kg)).toEqual([]);
      expect(words(barView(kg)), String(kg)).toBe(say);
      expect(barView(kg), String(kg)).toContain('class="bart"');
    }
  });
  it('draws a full bar where a side has more plates than it holds, and still says them all', () => {
    expect(drawn(barView(400))).toHaveLength(plates(400)!.side.length);
    expect(plates(1000)!.side.length).toBeGreaterThan(10);
    expect(drawn(barView(1000))).toHaveLength(10);
    expect(words(barView(1000)).match(/25/g)).toHaveLength(19);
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
