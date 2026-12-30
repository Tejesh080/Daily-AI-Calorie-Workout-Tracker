import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setDB } from '../src/foods';
import { MOST, TABLE, oneMore, tableHtml, tableStart, tableSum } from '../src/views/welcometable';

// The first screen (31 December 2026): dal, roti and chai with what they come to, and a tap has one more of one.
const el: Record<string, { innerHTML: string; textContent: string }> = {};
beforeEach(() => {
  for (const k of ['wsum', 'wsumsr', 'dal', 'roti', 'chai']) el[k] = { innerHTML: '', textContent: '' };
  vi.stubGlobal('document', {
    getElementById: (id: string) => (id === 'wsum' ? { ...el.wsum, set innerHTML(v: string) { el.wsum.innerHTML = v; }, querySelector: () => null, querySelectorAll: () => [] } : el[id]),
    querySelector: (q: string) => el[/data-k="(\w+)"/.exec(q)?.[1] ?? ''] ?? null,
  }); // prettier-ignore
  tableStart();
});

describe('the food on the first screen', () => {
  it('has the calories of the food list, for a serving as people eat it', () => {
    const list = setDB(JSON.parse(readFileSync('public/foods.json', 'utf8')));
    const kcal = (id: string) => list.find((f) => String(f.id) === id)!.v[0]!;
    // a curry bowl of khatti dal, one chapati, a cup of chai with milk and sugar
    expect(Math.round((kcal('i-BFP170') * 363) / 100)).toBe(TABLE[0].kcal);
    expect(Math.round((kcal('i-ASC096') * 36) / 100)).toBe(TABLE[1].kcal);
    expect(Math.round((kcal('9000009') * 150) / 100)).toBe(TABLE[2].kcal);
  });
  it('adds up, and starts again after four of one', () => {
    expect(tableSum()).toBe(254);
    oneMore('roti');
    expect(tableSum()).toBe(327);
    expect(el.wsumsr.textContent).toBe('327 calories in this meal');
    expect(el.roti.innerHTML).toContain('<b>2 rotis</b>');
    expect(el.roti.innerHTML).toContain('146&nbsp;kcal');
    for (let n = 2; n < MOST; n++) oneMore('roti');
    expect(el.roti.innerHTML).toContain('Back to one');
    oneMore('roti');
    expect(tableSum()).toBe(254);
  });
  it('changes the words at once, and the figures when the calories have flown there', () => {
    let there = () => {};
    oneMore('dal', (_k, kcal, go) => {
      expect(kcal).toBe(126);
      there = go;
    });
    expect(el.wsumsr.textContent).toBe('380 calories in this meal');
    expect(el.wsum.innerHTML).toBe('');
    there();
    expect(el.wsum.innerHTML).toContain('dcol');
  });
  it('has one button for each food, which says what it does; the pictures are for the eye and the finger', () => {
    const h = tableHtml();
    expect(h.match(/<button type="button" class="wadd"/g)).toHaveLength(3);
    expect(h).toContain('<span class="sr">Have one more</span>');
    expect(h.match(/<img[^>]*alt=""[^>]*data-act="onemore"/g)).toHaveLength(3);
    expect(h).toContain('role="status">254 calories in this meal');
  });
});
