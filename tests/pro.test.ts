import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

describe('Pro promises match the server', () => {
  it('advertises the same daily AI cap the Edge Function enforces by default', () => {
    const server = /AI_DAILY_CAP'\) \?\? (\d+)/.exec(read('supabase/functions/ai-food/index.ts'))![1];
    const app = /PRO_DAILY_AI = (\d+)/.exec(read('src/views/pro.ts'))![1];
    expect(app).toBe(server);
  });
  it('does not advertise Pro before Play Billing exists: no price, no "coming soon" card in Settings', () => {
    const settings = read('src/views/settings.ts');
    expect(settings).not.toContain('Coming soon');
    expect(settings).not.toContain('a month');
    expect(settings).not.toContain('procard');
    // testers still reach the code from About
    expect(settings).toContain('data-act="pro"');
    expect(settings).toContain('Have a tester code?');
  });
});
