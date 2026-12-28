// "Tell it your workout" against the real AI: the request of the Edge Function, its cleaning of the answer, the app's cleaning after it, and the
// rows of the check screen. Alone with `npm run eval -- workouts`, or in GitHub's Actions tab (AI test set, "Only the workouts").
import { appendFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { extractJson } from '../supabase/functions/ai-food/sanitize';
import { WORKOUT_PROMPT, sanitizeWorkout, workoutBody } from '../supabase/functions/ai-food/workout';
import { KEY, few, send, type Talk } from './send';
import { WORKOUTS, type WorkoutCase } from './workoutcases';
import { gateWorkouts, scoreWorkout, type WorkoutScore } from './workoutscore';

type Result = WorkoutScore & { c: WorkoutCase; note: string; log: Talk[]; s: number };

async function run(c: WorkoutCase): Promise<Result> {
  const log: Talk[] = [],
    t0 = performance.now(),
    done = (r: WorkoutScore, note = ''): Result => ({ ...r, c, note, log, s: (performance.now() - t0) / 1000 });
  try {
    const told = sanitizeWorkout(sanitizeWorkout(extractJson(await send(workoutBody(c.text, process.env.AI_MODEL || undefined, c.last), log))));
    return told ? done(scoreWorkout(told, c), told.note) : done({ pass: false, silent: false, why: ['answer could not be read'], asks: [] });
  } catch (e) {
    return done({ pass: false, silent: false, why: [`no answer: ${String(e).slice(0, 80)}`], asks: [] });
  }
}

describe('workouts told in one’s own words', () => {
  it('can be scored, before any answer is paid for', () => {
    for (const c of WORKOUTS) expect(scoreWorkout({ moves: [], others: [], note: '' }, c).why.length, c.id).toBe(c.moves.length + (c.others?.length ?? 0));
  });

  it.skipIf(!KEY)('come out as they were said', async () => {
    // More than once when asked: the AI wrote pounds down as kilos in one try of two.
    const times = Math.min(5, Math.max(1, +(process.env.TIMES || 1))),
      results = await few(Array.from({ length: times }, () => WORKOUTS).flat(), run, 8),
      g = gateWorkouts(results),
      md = [
        `## Workouts: ${g.passed} of ${g.total} exactly as said, ${g.silent} with a wrong weight nobody is told about: ${g.ok ? 'OK' : 'NOT OK'} to merge`,
        '',
        '| Result | Case | Time | Note of the AI | What the app asks | What was off |',
        '| --- | --- | --- | --- | --- | --- |',
        ...results.map((r) => `| ${r.pass ? 'pass' : 'FAIL'}${r.silent ? ' (unseen)' : ''} | ${r.c.id} | ${r.s.toFixed(1)} s | ${r.note} | ${r.asks.join('; ')} | ${r.why.join('; ')} |`),
        '',
      ].join('\n');
    const all = `${md}\n### What the AI was sent and what it replied\n\n\`\`\`\n${WORKOUT_PROMPT}\n\`\`\`\n${results.map((r) => `\n**${r.c.id}**\n\`\`\`\n${r.log.map((t) => `> ${t.ask}\n< ${t.reply}`).join('\n')}\n\`\`\``).join('\n')}\n`;
    writeFileSync(new URL('./report-workouts.md', import.meta.url), all);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, all);
    console.log(md);
    for (const r of results.filter((q) => !q.pass || q.note)) console.log(`${r.c.id}\n${r.log.map((t) => `> ${t.ask}\n< ${t.reply}`).join('\n')}`);
    expect(g.silent, 'wrong weights that nobody is told about').toBe(0);
    expect(g.passed, `workouts exactly as said out of ${g.total} (nine of ten needed)`).toBeGreaterThanOrEqual(Math.ceil(g.total * 0.9));
  });
});
