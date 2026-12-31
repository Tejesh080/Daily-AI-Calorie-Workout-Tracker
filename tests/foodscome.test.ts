import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';

// Found on 31 December 2026: on the website, where the foods are fetched, “The food list didn’t load. Check your connection.” stayed on the
// screen after the connection had come back, and typing more did not ask again. Only closing the sheet did.
afterEach(() => vi.unstubAllGlobals());

it('are asked for again once there is a connection, and the search that waited for them is told', async () => {
  vi.resetModules();
  const heard: (() => void)[] = [];
  let net = false;
  vi.stubGlobal('addEventListener', (k: string, f: () => void) => void (k === 'online' && heard.push(f)));
  vi.stubGlobal('fetch', vi.fn(async () => {
    if (!net) throw new TypeError('Failed to fetch');
    return { ok: true, json: async () => JSON.parse(readFileSync('public/foods.json', 'utf8')) };
  })); // prettier-ignore
  const { dbReady, foodsCame, loadDB } = await import('../src/foods'),
    told = vi.fn();
  foodsCame.push(told);
  await expect(loadDB()).rejects.toThrow('Failed to fetch');
  await expect(loadDB()).rejects.toThrow('Failed to fetch');
  expect(heard).toHaveLength(1); // however often it was tried
  // A connection that was none, and then a real one.
  heard.pop()!();
  await vi.waitFor(() => expect(heard).toHaveLength(1));
  expect([dbReady(), told.mock.calls.length]).toEqual([false, 0]);
  net = true;
  heard.pop()!();
  await vi.waitFor(() => expect(told).toHaveBeenCalledTimes(1), 20_000);
  expect([dbReady(), heard.length]).toEqual([true, 0]);
});
it('come into the search of Add food and of a recipe', () => {
  for (const [file, draws] of [['food', "foodsCame.push(() => F.mode === 'search' && updateResults());"], ['recipe', 'foodsCame.push(showFound);']]) expect(readFileSync(`src/views/${file}.ts`, 'utf8')).toContain(draws);
});
