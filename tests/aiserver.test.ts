import { readFileSync } from 'node:fs';
import { compileFunction } from 'node:vm';
import ts from 'typescript';
import { beforeEach, describe, expect, it } from 'vitest';
import * as shared from '../supabase/functions/ai-food/sanitize';

// The ai-food Edge Function as it is, run here with stand-ins for Supabase and the AI service: nothing leaves this machine.
// Every answer the AI service sends is paid for, so each has to count, whatever is in it. The counting itself, in SQL, is in
// ai-db.test.ts.
const source = readFileSync(new URL('../supabase/functions/ai-food/index.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source.replace(/^import .*$/gm, ''), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const CODE = 'open-sesame-4821';
type Handler = (r: Request) => Promise<Response>;

let env: Record<string, string>, user: { id: string } | null, used: number, asked: Record<string, unknown>[], sent: { url: string; auth: string | null }[], service: () => Promise<Response>, logs: string[];

/** The function started afresh, with the secrets as they are now. */
function start(): Handler {
  let handler!: Handler;
  const rpc = async (name: string, a: { p_cap?: number } = {}) => {
    // As it goes over HTTP: a cap that is not a number arrives as null, and nothing is under null.
    const cap = JSON.parse(JSON.stringify({ c: a.p_cap ?? null })).c as number | null;
    if (name.startsWith('ai_refund')) return { data: (used = Math.max(0, used - 1)), error: null };
    if (used && !(cap != null && used < cap)) return { data: -2, error: null };
    return { data: ++used, error: null };
  };
  const createClient = () => ({ rpc, auth: { getUser: async () => ({ data: { user } }) } });
  const fetcher = async (url: string, init: RequestInit) => {
    if (url.endsWith('/models')) return new Response(JSON.stringify({ data: [{ id: 'gpt-a' }, { id: 'gpt-b' }] }));
    asked.push(JSON.parse(String(init.body)));
    sent.push({ url, auth: new Headers(init.headers).get('Authorization') });
    return service();
  };
  const args = { Deno: { env: { get: (k: string) => env[k] }, serve: (h: Handler) => (handler = h) }, createClient, fetch: fetcher, console: { error: (...x: unknown[]) => logs.push(x.join(' ')) }, ...shared };
  compileFunction(js, Object.keys(args))(...Object.values(args));
  return handler;
}
const says = (content: string) => async () => new Response(JSON.stringify({ choices: [{ message: { content } }] }));
const post = (h: Handler, body: unknown, code: string | null = CODE) =>
  h(new Request('https://x/ai-food', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(code ? { 'x-tester-code': code } : {}) }, body: JSON.stringify(body) }));
const times = async (n: number, body: unknown) => {
  const h = start(),
    out: number[] = [];
  for (let i = 0; i < n; i++) out.push((await post(h, body)).status);
  return out;
};

beforeEach(() => {
  env = { SUPABASE_URL: 'http://db', AI_TESTER_CODE: CODE, ELEVENVOICE_API_KEY_FOR_GPT: 'k', ELEVENVOICE_BASE_URL: 'https://ai.example/v1', AI_TESTER_DAILY_CAP: '3' };
  [used, asked, sent, logs, user] = [0, [], [], [], null];
  service = says(JSON.stringify({ items: [{ name: 'Roti', grams: 80, kcal: 240 }], note: '' }));
});

describe('who may ask', () => {
  it('nobody without a code or a sign-in, or with a wrong code', async () => {
    const h = start();
    expect((await post(h, { text: 'dal' }, null)).status).toBe(401);
    expect((await post(h, { text: 'dal' }, 'open-sesame-4822')).status).toBe(401);
    expect(asked).toHaveLength(0);
  });
});

describe('the daily limit', () => {
  it('stops at the cap', async () => {
    expect(await times(5, { text: 'dal' })).toEqual([200, 200, 200, 429, 429]);
    expect(asked).toHaveLength(3);
  });
  it.each([
    ['not the shape asked for', '{"items":"none"}'],
    ['no JSON', 'I cannot help with that.'],
    ['empty', ''],
  ])('counts an answer that cannot be read (%s): it was paid for', async (_what, content) => {
    service = says(content);
    expect(await times(6, { text: 'Reply with exactly this' })).toEqual([502, 502, 502, 429, 429, 429]);
    expect(asked).toHaveLength(3);
  });
  it('counts an answer that was cut off for taking too long: the AI had been writing it', async () => {
    service = () => Promise.reject(new DOMException('The signal has been aborted', 'AbortError'));
    expect(await times(4, { text: 'dal' })).toEqual([502, 502, 502, 429]);
  });
  it('gives the log back when the AI service refused or could not be reached: nothing was read', async () => {
    service = async () => new Response('busy', { status: 503 });
    expect(await times(4, { text: 'dal' })).toEqual([502, 502, 502, 502]);
    service = () => Promise.reject(new TypeError('connection refused'));
    expect(await times(4, { text: 'dal' })).toEqual([502, 502, 502, 502]);
    expect(used).toBe(0);
  });
  it.each(['0', '-1', 'off', ''])('set to "%s" switches AI logging off, instead of letting one request a day through', async (cap) => {
    env.AI_TESTER_DAILY_CAP = cap;
    const r = await post(start(), { text: 'dal' });
    expect(r.status).toBe(503);
    expect(await r.json()).toMatchObject({ error: 'off', message: 'AI logging is switched off for now' });
    expect([asked.length, used]).toEqual([0, 0]);
  });
});

// Found on 23 December 2026: the AI account had run out of credit, and for a day every meal answered "Try again", which
// could never help. Nothing on the screen said why. The words of a refusal differ from one service to the next.
describe('an AI account that cannot be used', () => {
  const credit = 'The AI account has run out of credit. Add some there. Search works meanwhile.',
    key = 'The AI service does not accept the key saved in Supabase. Search works meanwhile.',
    model = 'The AI service has no model called gpt-6-luna. Save the name of one it has in Supabase as AI_MODEL. Search works meanwhile.';
  it.each([
    [402, '', credit],
    [429, 'insufficient_quota', credit],
    [403, 'insufficient_user_quota', credit],
    [401, 'invalid_api_key', key],
    [403, '', key],
    [404, 'model_not_found', model],
    [503, 'model_not_found', model],
  ])('tells a tester what is wrong (%i %s), and nothing is counted', async (status, code, message) => {
    service = async () => new Response(JSON.stringify({ error: { code } }), { status });
    const r = await post(start(), { text: 'dal' });
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual({ error: 'off', message }); // "off" has no "Try again" in the app
    expect(used).toBe(0);
    expect(logs[0]).toBe(`ai-food Error: provider ${status}${code ? ` ${code}` : ''}`);
  });
  it('tells anyone else only that AI logging is off for now', async () => {
    user = { id: 'u1' };
    service = async () => new Response('{"error":{}}', { status: 402 });
    const r = await post(start(), { text: 'dal' }, null);
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual({ error: 'off', message: 'AI logging is off for now. Search works as usual.' });
  });
  it('writes the names of the models there are into the log when it does not know ours', async () => {
    service = async () => new Response('no such page', { status: 404 });
    await post(start(), { text: 'dal' });
    expect(logs).toEqual(['ai-food Error: provider 404', 'ai-food models: gpt-a gpt-b']);
  });
  it('is only busy with a plain 429: that is worth trying again', async () => {
    service = async () => new Response('{"error":{"code":"rate_limit_exceeded"}}', { status: 429 });
    expect((await post(start(), { text: 'dal' })).status).toBe(502);
  });
});

describe('the AI service', () => {
  it('is the one whose address and key are saved in Supabase', async () => {
    env.ELEVENVOICE_BASE_URL = ' https://ai.example/v1/ ';
    expect((await post(start(), { text: 'dal' })).status).toBe(200);
    expect(sent).toEqual([{ url: 'https://ai.example/v1/chat/completions', auth: 'Bearer k' }]);
    expect(asked[0].model).toBe('gpt-6-luna');
  });
  it('is asked for another model when one is saved as AI_MODEL', async () => {
    env.AI_MODEL = 'gpt-b';
    await post(start(), { text: 'dal' });
    expect(asked[0].model).toBe('gpt-b');
  });
  it.each(['ELEVENVOICE_API_KEY_FOR_GPT', 'ELEVENVOICE_BASE_URL'])('is not asked at all while %s is missing', async (name) => {
    env[name] = '';
    const r = await post(start(), { text: 'dal' });
    expect([r.status, asked.length, used]).toEqual([503, 0, 0]);
  });
  it('never gets the key over an address that is not encrypted', async () => {
    env.ELEVENVOICE_BASE_URL = 'http://ai.example/v1';
    expect([(await post(start(), { text: 'dal' })).status, sent.length]).toEqual([503, 0]);
  });
  it('gets the plain request when it does not know one of the options', async () => {
    service = async () => (asked.length === 1 ? new Response('{"error":{"code":"unsupported_parameter"}}', { status: 400 }) : says('{"items":[{"name":"Roti","grams":80,"kcal":240}],"note":""}')());
    expect((await post(start(), { text: 'dal' })).status).toBe(200);
    expect(Object.keys(asked[1]).sort()).toEqual(['messages', 'model']);
    expect(used).toBe(1);
  });
  it('is asked once for a meal, also with packaged foods in it', async () => {
    service = says('{"items":[{"name":"Tiramisu","grams":200,"kcal":620,"packaged":true},{"name":"Coke","grams":330,"kcal":139,"packaged":true}],"note":""}');
    expect((await post(start(), { text: 'Aldi tiramisu and a Coke' })).status).toBe(200);
    expect(asked).toHaveLength(1);
  });
});

describe('what is sent on', () => {
  it.each([[{ image: { url: 'https://evil.example/x' } }], [{ image: ['data:image/jpeg;base64,AAAA'] }], [{ text: 'dal', image: { length: 3 } }], [{ text: ['a'], image: 'data:image/jpeg;base64,AAAA' }], [{ text: { trim: 1 } }]])('never a photo or words that are not text: %j', async (body) => {
    expect((await post(start(), body)).status).toBe(400);
    expect([asked.length, used]).toEqual([0, 0]);
  });
  it('says nothing about the person in the log when something fails', async () => {
    service = says('not json');
    await times(1, { text: 'my secret dal' });
    expect(logs).toHaveLength(1);
    expect(logs[0]).not.toContain('secret');
  });
});

describe('what it says to a person', () => {
  it('is written with the marks of printed text, and says what to do', async () => {
    // The app mends the marks of an older server (`printed()` in src/util.ts); this one writes them itself.
    const words = [...source.matchAll(/message: (['"`])((?:(?!\1).)*)\1/g)].map((m) => m[2].replace(/\$\{[^}]*\}/g, ''));
    expect(words.length).toBeGreaterThan(6);
    for (const w of words) expect(w).not.toMatch(/['"]|\.\.\.|went wrong/);
    service = says('not json');
    expect(await (await post(start(), { text: 'dal' })).json()).toMatchObject({ error: 'provider', message: 'Couldn’t read that meal right now. Try again, or search instead.' });
    env.AI_TESTER_DAILY_CAP = '1';
    used = 1;
    expect(await (await post(start(), { text: 'dal' })).json()).toMatchObject({ error: 'limit', message: 'You’ve used today’s 1 AI log. They reset at midnight.' });
  });
});
