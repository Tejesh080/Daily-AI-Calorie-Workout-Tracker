import { afterEach, describe, expect, it, vi } from 'vitest';
import { send, type Talk } from '../evals/send';
import evalConfig from '../vitest.eval.config';
import type { AiBody } from '../supabase/functions/ai-food/sanitize';

// 28 December 2026: both test sets ran at the same moment, the AI service turned most of the questions away as too many at once, and
// each was asked again without a wait. A test that says "not OK to merge" has to mean the answers.
const body = { messages: [{ role: 'user', content: 'two rotis' }] } as unknown as AiBody;
const said = (text: string) => new Response(JSON.stringify({ choices: [{ message: { content: text } }] }));
const busy = () => new Response('{"error":{"message":"Too many requests"}}', { status: 429 });
/** The service gives these replies one after the other; `at` is when each was asked for, in s. */
function service(...replies: (() => Response)[]) {
  const at: number[] = [],
    t0 = Date.now();
  vi.stubGlobal('fetch', vi.fn(async () => (at.push(Math.round((Date.now() - t0) / 1000)), replies[Math.min(at.length, replies.length) - 1]())));
  return at;
}
afterEach(() => (vi.useRealTimers(), vi.unstubAllGlobals()));

describe('how the AI test sets ask', () => {
  it('waits longer each time the service is busy, then takes the answer', async () => {
    vi.useFakeTimers();
    const at = service(busy, busy, () => said('ok')),
      log: Talk[] = [],
      text = send(body, log);
    await vi.runAllTimersAsync();
    expect(await text).toBe('ok');
    expect(at).toEqual([0, 3, 11]);
    expect(log).toHaveLength(1);
  });
  it('gives up on a service that stays busy, and says so', async () => {
    vi.useFakeTimers();
    const at = service(busy),
      log: Talk[] = [],
      text = send(body, log).catch(String);
    await vi.runAllTimersAsync();
    expect(await text).toContain('provider 429');
    expect(at).toHaveLength(5);
    expect(log[0].reply).toContain('NO ANSWER');
  });
  it('asks no more than twice when the question itself is refused', async () => {
    const at = service(() => new Response('no such model', { status: 400 }));
    await expect(send(body, [])).rejects.toThrow('provider 400');
    expect(at).toHaveLength(2);
  });
  it('runs one set after the other', () => expect((evalConfig as { test: { fileParallelism?: boolean } }).test.fileParallelism).toBe(false));
});
