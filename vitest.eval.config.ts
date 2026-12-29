import { defineConfig } from 'vitest/config';

// The AI test sets call the real AI, so they run on their own (`npm run eval`), never with `npm test`, and one after the other: at the same
// moment they were turned away as too many at once (28 December 2026, tests/evalsend.test.ts).
export default defineConfig({
  test: { environment: 'node', include: ['evals/**/*.eval.ts'], testTimeout: 15 * 60 * 1000, fileParallelism: false },
});
