import { coach, type Coach } from '../coach';
import TELLS from './tells.json';

// The still pictures of the exercises, drawn with the app's own 3D woman and man by scripts/moves/stills.mjs. The small ones stand in every list; the
// pairs (first and second pose beside each other) on an exercise's own page until he moves there, and where a phone cannot move him.
const urls = (all: Record<string, string>) => new Map(Object.entries(all).map(([path, url]) => [path.split('/').pop()!.slice(0, -5), url]));
const SMALL = { m: urls(import.meta.glob('./pics/*.webp', { eager: true, query: '?url', import: 'default' })), f: urls(import.meta.glob('./hers/pics/*.webp', { eager: true, query: '?url', import: 'default' })) },
  PAIRS = { m: urls(import.meta.glob('./pairs/*.webp', { eager: true, query: '?url', import: 'default' })), f: urls(import.meta.glob('./hers/pairs/*.webp', { eager: true, query: '?url', import: 'default' })) };

/** The address of the small picture of an exercise of the library, or ''. */
export const picOf = (k: string, who: Coach = coach()) => SMALL[who].get(k) ?? '';
/** The address of its two poses, or ''. */
export const pairOf = (k: string, who: Coach = coach()) => PAIRS[who].get(k) ?? '';
/** Which of the two poses says most: 0 the first, 1 the second. The same table tells scripts/moves/stills.mjs the moment of the small picture. */
export const tells = (k: string): 0 | 1 => (((TELLS as Record<string, number | undefined>)[k] ?? 1) < 0.5 ? 0 : 1);
