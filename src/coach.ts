// Who shows the exercises: the woman or the man, never both (owner, 29 December 2026: “few animations are women and few are men, and the rest are in 3d
// mascular man one's”). It follows Female or Male from the start, and Coach in Settings changes it. The calories never read this: they go on with
// what was chosen when starting (Profile.sex).
import { S } from './app';

export type Coach = 'f' | 'm';
export const coach = (): Coach => S?.prefs?.coach ?? (S?.profile?.sex === 'f' ? 'f' : 'm');
