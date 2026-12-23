// Fixes from Factory's review of the AI food logging (27 November 2026).
import { describe, expect, it } from 'vitest';
import { MAX_TEXT, SYSTEM_PROMPT, checkInput, withoutLabelHint } from '../supabase/functions/ai-food/sanitize';
import { fitSaid, httpTransport, AiError } from '../src/ai';

describe('"Check again" with a long description', () => {
  it('keeps the correction whole and shortens the description so the server takes it', () => {
    const said = fitSaid('x'.repeat(500), 'It was the whole 415 g pack');
    expect(said.length).toBeLessThanOrEqual(MAX_TEXT);
    expect(said.endsWith('. It was the whole 415 g pack')).toBe(true);
    expect(checkInput({ text: said })).toBeNull();
    expect(fitSaid('2 rotis', '')).toBe('2 rotis');
  });
});

describe('the hint to photograph the label', () => {
  it('goes once a label was read, never a warning about another food', () => {
    expect(withoutLabelHint('A photo of the label gives the exact numbers.')).toBe('');
    expect(withoutLabelHint('The dal may have more oil than it looks.')).toBe('The dal may have more oil than it looks.');
    expect(withoutLabelHint('A photo of the label gives the exact numbers. Left out: Chai. The AI could not work out how much it was. Tell it below.')).toBe('Left out: Chai. The AI could not work out how much it was. Tell it below.');
  });
});

describe('labels printed in kJ only', () => {
  it('tells the meal model to divide kJ by 4.184', () => {
    expect(SYSTEM_PROMPT).toMatch(/only kJ is printed, divide by 4\.184/);
  });
});

describe('a request that never comes back', () => {
  it('gives up after a while with the offline message instead of spinning forever', async () => {
    let signal: AbortSignal | undefined;
    const fetcher = (async (_u: string, init: RequestInit) => {
      signal = init.signal ?? undefined;
      throw new DOMException('timed out', 'TimeoutError');
    }) as unknown as typeof fetch;
    const t = httpTransport('https://x/fn', async () => 'tok', fetcher);
    await expect(t({ text: 'dal' })).rejects.toBeInstanceOf(AiError);
    expect(signal).toBeDefined();
  });
});
