import { coach, type Coach } from './coach';
import { GROUPS, muscleGroups, type Group } from './muscles';

// One muscle close up, lit on the body it belongs to (scripts/muscles_3d/tiles.mjs): on the tile that lists its exercises, and beside an exercise the 3D
// man does not show. The name beside it says what it is, so it is not read out.
const PICS: Record<string, string> = import.meta.glob('./objects/muscles/**/*.webp', { eager: true, query: '?url', import: 'default' });
export const musclePic = (g: Group, who: Coach = coach()) => PICS[`./objects/muscles/${who === 'f' ? 'f/' : ''}${g.toLowerCase()}.webp`];
/** The muscle an exercise is for: the first of its list ("Back, biceps"). */
export const mainMuscle = (list: string): Group | null => GROUPS.find((g) => muscleGroups(list)[g] === 1) ?? null;
