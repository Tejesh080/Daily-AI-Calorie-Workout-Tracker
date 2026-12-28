import { GROUPS, muscleGroups } from '../muscles';

/** How brightly each muscle shines in an exercise, in the order of GROUPS: the first one it names most, the others less. */
export const litOf = (muscles: string): number[] => {
  const g = muscleGroups(muscles);
  return GROUPS.map((x) => (g[x] ? (g[x] === 1 ? 1 : 0.55) : 0));
};
