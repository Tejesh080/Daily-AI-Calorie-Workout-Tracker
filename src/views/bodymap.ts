import { GROUPS, muscleGroups, type Group } from '../muscles';
import { exOf } from '../session';
import { coach } from '../coach';
import type { Session } from '../state';

// The muscles of a workout at a glance: the body from the front and from the back, with what was worked in lime (29 December 2026). Beside every
// workout, planned or done, and large where one is about to begin or has just ended. The pictures are of the owner's own body in 3D, drawn by
// scripts/muscles_3d/tiles.mjs: one sheet with the body and, beside it, each muscle by itself to lay over it. The words beside it name what it
// shows, so it is not read out.

/** How much of each muscle a workout has, from 0 to 1, against the one it has most of. */
export type Lit = ReadonlyMap<Group, number>;
/** From its exercises with their sets: a second muscle counts half, as everywhere (src/muscles.ts). What has less than a sixth of the most stays dark. */
export function litBy(sets: Iterable<readonly [k: string, n: number]>): Map<Group, number> {
  const all = new Map<Group, number>();
  for (const [k, n] of sets) for (const [g, w] of Object.entries(muscleGroups(exOf(k).m)) as [Group, number][]) all.set(g, (all.get(g) ?? 0) + w * n);
  const top = Math.max(0, ...all.values());
  return new Map([...all].filter(([, v]) => v > top / 6).map(([g, v]) => [g, v / top]));
}
/** The sets that were done in a workout, exercise by exercise. */
export const doneSets = (s: Pick<Session, 'ex'>): [string, number][] => Object.entries(s.ex).map(([k, rows]) => [k, rows.filter((x) => x.ok).length]);
/** The muscles a side of the body does not show. */
const HID: Record<'fr' | 'bk', readonly Group[]> = { fr: ['Hips'], bk: ['Chest', 'Biceps'] };
/** The body with what is lit on it. `cls`: "big" where it leads. */
export function bodyMap(lit: Lit, cls = ''): string {
  const side = (s: 'fr' | 'bk') => `<i class="${s}">${GROUPS.map((g, i) => (lit.has(g) && !HID[s].includes(g) ? `<i style="--x:${i + 1};--o:${(0.3 + 0.7 * lit.get(g)!).toFixed(2)}"></i>` : '')).join('')}</i>`;
  return `<span class="bmap${coach() === 'f' ? ' her' : ''}${cls ? ` ${cls}` : ''}" aria-hidden="true">${side('fr')}${side('bk')}</span>`;
}
