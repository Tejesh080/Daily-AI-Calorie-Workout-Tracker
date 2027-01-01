import { readFileSync } from 'node:fs';
import { compileFunction } from 'node:vm';
import ts from 'typescript';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as product from '../supabase/functions/ai-food/product';
import * as shared from '../supabase/functions/ai-food/sanitize';
import * as workout from '../supabase/functions/ai-food/workout';

// The ai-food Edge Function as it is, run here with stand-ins for Supabase and the AI service: nothing leaves this machine.
// Every answer the AI service sends is paid for, so each has to count, whatever is in it. The counting itself, in SQL, is in
// ai-db.test.ts.
const source = readFileSync(new URL('../supabase/functions/ai-food/index.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source.replace(/^import .*$/gm, ''), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const CODE = 'open-sesame-4821';
type Handler = (r: Request) => Promise<Response>;

let env: Record<string, string>, user: { id: string } | null, used: number, asked: Record<string, unknown>[], sent: { url: string; auth: string | null }[], service: () => Promise<Response>, page: () => Promise<Response>, lookups: Record<string, unknown>[], dbDown: boolean, logs: string[], notes: string[], opened: string[], shelf: () => Promise<Response>, shelves: { q: string; headers: Record<string, string> }[];

/** Whether the person has Pro, and what everybody together has used today. */
let pro = true,
  everyone = 0;
/** The function started afresh, with the secrets as they are now. */
function start(): Handler {
  let handler!: Handler;
  const rpc = (name: string, a: { p_cap?: number; p_all?: number }): number | null => {
    if (name === 'ai_take' && !pro) return -1;
    if (name === 'ai_take_free' && !(a.p_cap! > 0 && a.p_all! > everyone)) return -3;
    const cap = a.p_cap ?? null; // a cap that is not a number arrives as null, and nothing is under null
    if (name.startsWith('ai_refund')) {
      used = Math.max(0, used - 1);
      return null;
    }
    if (used && !(cap != null && used < cap)) return -2;
    return ++used;
  };
  const fetcher = async (url: string, init: RequestInit) => {
    const auth = new Headers(init.headers).get('Authorization');
    if (url.startsWith('http://db/rest/v1/ai_tester_usage') || init.method === 'HEAD') {
      opened.push(`${init.method ?? 'GET'} ${url}`);
      expect(auth).toBe(init.method === 'HEAD' ? null : 'Bearer service');
      if (dbDown) throw new TypeError('unreachable');
      return new Response(init.method === 'HEAD' ? null : '[]', { status: init.method === 'HEAD' ? 404 : 200 });
    }
    if (url.startsWith('http://db/')) {
      if (dbDown) return new Response('{"message":"down"}', { status: 503 });
      if (url === 'http://db/auth/v1/user') return user && auth === 'Bearer jwt' ? new Response(JSON.stringify(user)) : new Response('{}', { status: 401 });
      if (auth !== 'Bearer service') return new Response('{}', { status: 401 });
      const n = rpc(url.replace('http://db/rest/v1/rpc/', ''), JSON.parse(String(init.body)));
      return n == null ? new Response(null, { status: 204 }) : new Response(String(n));
    }
    if (url.startsWith('https://search.openfoodfacts.org/')) {
      expect([init.method, init.body]).toEqual([undefined, undefined]);
      shelves.push({ q: new URL(url).searchParams.get('q')!, headers: Object.fromEntries(new Headers(init.headers)) });
      return Promise.race([shelf(), new Promise<Response>((_, no) => init.signal?.addEventListener('abort', () => no(new DOMException('timed out', 'TimeoutError'))))]);
    }
    if (url.endsWith('/models')) return new Response(JSON.stringify({ data: [{ id: 'gpt-a' }, { id: 'gpt-b' }] }));
    if (url.endsWith('/responses')) {
      lookups.push(JSON.parse(String(init.body)));
      return page();
    }
    asked.push(JSON.parse(String(init.body)));
    sent.push({ url, auth });
    // As a real fetch does, it ends when the function gives up.
    return Promise.race([service(), new Promise<Response>((_, no) => init.signal?.addEventListener('abort', () => no(new DOMException('The signal has been aborted', 'AbortError'))))]);
  };
  const args = { Deno: { env: { get: (k: string) => env[k] }, serve: (h: Handler) => (handler = h) }, fetch: fetcher, console: { error: (...x: unknown[]) => logs.push(x.join(' ')), log: (...x: unknown[]) => notes.push(x.join(' ')) }, ...shared, ...workout, ...product };
  compileFunction(js, Object.keys(args))(...Object.values(args));
  return handler;
}
const says = (content: string) => async () => new Response(JSON.stringify({ choices: [{ message: { content } }] }));
const post = (h: Handler, body: unknown, code: string | null = CODE) =>
  h(new Request('https://x/ai-food', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(code ? { 'x-tester-code': code } : { Authorization: 'Bearer jwt' }) }, body: JSON.stringify(body) }));
const times = async (n: number, body: unknown) => {
  const h = start(),
    out: number[] = [];
  for (let i = 0; i < n; i++) out.push((await post(h, body)).status);
  return out;
};

beforeEach(() => {
  env = { SUPABASE_URL: 'http://db', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service', AI_TESTER_CODE: CODE, AI_WEB_SEARCH: '1', ELEVENVOICE_API_KEY_FOR_GPT: 'k', ELEVENVOICE_BASE_URL: 'https://ai.example/v1', AI_TESTER_DAILY_CAP: '3' };
  [used, asked, sent, logs, user, lookups, notes, dbDown, opened, shelves] = [0, [], [], [], null, [], [], false, [], []];
  [pro, everyone] = [true, 0];
  shelf = async () => new Response('{"count":0,"hits":[]}');
  page = async () => new Response('{}', { status: 404 });
  service = says(JSON.stringify({ items: [{ name: 'Roti', grams: 80, kcal: 240 }], note: '' }));
});

describe('someone who is signed in', () => {
  const jwt = async (h: Handler) => h(new Request('http://f/ai-food', { method: 'POST', headers: { Authorization: 'Bearer jwt' }, body: JSON.stringify({ text: 'dal' }) }));
  beforeEach(() => {
    user = { id: 'u1' };
    pro = false;
  });
  it('has ten free meals a day without a code, and is told when they are used up', async () => {
    const h = start(),
      first = await jwt(h);
    expect(first.status).toBe(200);
    expect(await first.json()).toMatchObject({ left: 9 });
    used = 10;
    const no = await jwt(h);
    expect([no.status, (await no.json()).message]).toEqual([429, 'You’ve used today’s 10 AI logs. They reset at midnight.']);
  });
  it('is told when everyone together has used the day up, or when it is switched off, in words that are true', async () => {
    everyone = 200;
    expect((await (await jwt(start())).json()).message).toMatch(/^So many people used AI logging today/);
    env.AI_FREE_ALL = '0';
    everyone = 0;
    const off = await jwt(start());
    expect([off.status, (await off.json()).message]).toEqual([429, 'AI logging is switched off for now. Search works meanwhile.']);
    expect(asked).toHaveLength(0);
  });
  it('has the larger allowance with Pro', async () => {
    pro = true;
    expect(await (await jwt(start())).json()).toMatchObject({ left: 29 });
  });
});

describe('a workout in one’s own words', () => {
  const TOLD = { moves: [{ name: 'Barbell bench press', sets: [{ kg: 40, reps: 8 }, { reps: 8 }] }], others: [{ name: 'Walk', min: 20 }], note: '' };
  it('is read with its own instructions, and counts as one use like a meal', async () => {
    service = says(JSON.stringify(TOLD));
    const r = await post(start(), { text: ' Bench 40 kg 8, 8 ', workout: true, last: 'x' });
    expect([r.status, await r.json()]).toEqual([200, { moves: [{ name: 'Barbell bench press', timed: false, sets: [{ kg: 40, r: 8 }, { kg: null, r: 8 }] }], others: [{ name: 'Walk', min: 20 }], note: '', left: 2 }]);
    expect(used).toBe(1);
    expect((asked[0].messages as { content: string }[])[0].content).toBe(workout.WORKOUT_PROMPT);
    expect((asked[0].messages as { content: string }[])[1].content).toMatch(/^Workout: Bench 40 kg 8, 8\n/);
    expect(notes.join(' ')).toContain('workout moves=1 others=1');
    expect([...logs, ...notes].join(' ')).not.toMatch(/Bench|Walk/i); // numbers only
  });
  it('needs words, and is turned away before it is counted', async () => {
    const h = start();
    expect((await post(h, { workout: true })).status).toBe(400);
    expect((await post(h, { workout: true, image: 'data:image/jpeg;base64,AAAA' })).status).toBe(400);
    expect([used, asked.length]).toEqual([0, 0]);
  });
  it('says so in words for a workout when the answer cannot be read, without a second paid try', async () => {
    service = says('sorry');
    const r = await post(start(), { text: 'bench', workout: true });
    expect([r.status, (await r.json()).message]).toEqual([502, 'Couldn’t read that workout right now. Try again.']);
    expect(asked).toHaveLength(1);
  });
  // What the real AI wrote once in 120 on 29 December 2026: a stray comma and quote in the name of the walk.
  const SLIP = '{"moves":[],"others":[{"name":"Walk","},{"name":"Cycling","min":40}],"note":""}';
  it('asks once more when a slip in the answer makes it unreadable, for the one use it was', async () => {
    let n = 0;
    service = () => says(n++ ? JSON.stringify(TOLD) : SLIP)();
    const r = await post(start(), { text: 'bench 40 kg 8, 8 and a walk', workout: true });
    expect([r.status, (await r.json()).others]).toEqual([200, [{ name: 'Walk', min: 20 }]]);
    expect([used, asked.length]).toEqual([1, 2]);
    expect(notes.join(' ')).toContain('others=1 asks=2');
  });
  it('and not a third time', async () => {
    service = says(SLIP);
    expect((await post(start(), { text: 'walked, then cycled 40 min', workout: true })).status).toBe(502);
    expect(asked).toHaveLength(2);
  });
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
    service = async () => new Response('busy', { status: 503, headers: { 'retry-after': '0' } });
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
  // Without a word about thinking, these models think at length before they answer: a meal then takes many seconds.
  it('is asked for only a little thinking when it cannot do without, and for no option at all only after that', async () => {
    const no = () => new Response('{"error":{"code":"unsupported_value","param":"reasoning_effort","message":"my secret dal"}}', { status: 400 });
    service = async () => (asked.length < 3 ? no() : says('{"items":[{"name":"Roti","grams":80,"kcal":240}],"note":""}')());
    expect((await post(start(), { text: 'dal' })).status).toBe(200);
    expect(asked.map((x) => x.reasoning_effort)).toEqual(['none', 'low', undefined]);
    expect(asked[1]).toMatchObject({ response_format: { type: 'json_object' }, max_completion_tokens: 4000 });
    expect(Object.keys(asked[2]).sort()).toEqual(['messages', 'model']);
    expect(used).toBe(1);
    expect(notes[0]).toContain('refused=reasoning_effort,reasoning_effort');
    expect(notes[0]).not.toContain('secret');
  });
  it('is asked once for a meal, also with packaged foods in it', async () => {
    service = says('{"items":[{"name":"Tiramisu","grams":200,"kcal":620,"packaged":true},{"name":"Coke","grams":330,"kcal":139,"packaged":true}],"note":""}');
    expect((await post(start(), { text: 'Aldi tiramisu and a Coke' })).status).toBe(200);
    expect(asked).toHaveLength(1);
  });
});

// Found on 23 December 2026: a typed meal took 16 s, almost 4 of them before the function had started.
describe('how long it takes', () => {
  afterEach(() => void vi.useRealTimers());
  // Found on 23 December 2026: two photos of a biryani took the AI 23.3 and 24.5 s, and the function gave up at 25.
  const after = (ms: number) => () => new Promise<Response>((yes) => setTimeout(() => void says('{"items":[{"name":"Biryani","grams":350,"kcal":600}]}')().then(yes), ms));
  it.each([
    [35, 200],
    [60, 502],
  ])('an answer after %i s', async (s, status) => {
    vi.useFakeTimers();
    service = after(s * 1000);
    const res = post(start(), { text: 'biryani' });
    await vi.advanceTimersByTimeAsync(s * 1000);
    expect((await res).status).toBe(status);
  });
  it('says how large the photo was, how long the AI service worked by its own clock, and what an answer without a count holds', async () => {
    service = async () => new Response(JSON.stringify({ id: 'x', choices: [{ message: { content: '{"items":[{"name":"Biryani","grams":350,"kcal":600}]}' } }], 'my secret meal': 1 }), { headers: { 'openai-processing-ms': '2100' } });
    await post(start(), { image: `data:image/jpeg;base64,${'A'.repeat(10_217)}` });
    expect(notes[0]).toMatch(/^ai-food ms take=\d+ ai=\d+ photo=10 api=2100 model=\S+ in=0 out=0 think=0 holds=id,choices meal items=1$/);
  });
  it('starts without loading a library, and the browser asks for permission once a day', async () => {
    expect(source).not.toMatch(/from '(npm|jsr|https?):/);
    const r = await start()(new Request('https://x/ai-food', { method: 'OPTIONS' }));
    expect([r.status, r.headers.get('Access-Control-Max-Age')]).toEqual([200, '86400']);
  });
  it('can be woken before the meal is typed, which counts for nothing and asks nobody', async () => {
    expect((await post(start(), {})).status).toBe(400);
    expect([used, asked.length]).toEqual([0, 0]);
  });
  // Found the same day: the function runs near the person and the database is in Mumbai, so from Australia the first
  // count took 1.7 s and the next one 0.45 s. The wake-up opens both connections, and the meal finds them open.
  it('opens its connections to the database and the AI service when it is woken, without the key and only for a right code', async () => {
    await post(start(), {});
    expect(opened).toEqual(['GET http://db/rest/v1/ai_tester_usage?select=n&limit=1', 'HEAD https://ai.example/v1']);
    opened = [];
    expect((await post(start(), {}, 'open-sesame-4822')).status).toBe(401);
    await post(start(), { text: 'dal' });
    expect(opened).toEqual([]);
  });
  it('is still woken when neither answers', async () => {
    dbDown = true;
    delete env.ELEVENVOICE_BASE_URL;
    const r = await post(start(), {});
    expect([r.status, (await r.json()).error]).toEqual([400, 'input']);
  });
  it('writes where the time went into the log, and nothing about the meal', async () => {
    service = async () => new Response(JSON.stringify({ model: 'gpt-b', choices: [{ message: { content: '{"items":[{"name":"Roti","grams":80,"kcal":240}],"note":""}' } }], usage: { prompt_tokens: 900, completion_tokens: 120, completion_tokens_details: { reasoning_tokens: 40 } } }));
    await post(start(), { text: 'my secret roti' });
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatch(/^ai-food ms take=\d+ ai=\d+ photo=0 api=0 model=gpt-b in=900 out=120 think=40 meal items=1$/);
  });
  it('says so when the count of the day cannot be reached', async () => {
    dbDown = true;
    const r = await post(start(), { text: 'dal' });
    expect([r.status, (await r.json()).error, asked.length]).toEqual([500, 'server', 0]);
  });
});

describe('packaged foods, looked up online', () => {
  const PAGE = { found: true, name: 'Food Envy Tiramisu', per100: { kcal: 268, protein: 3.9, carbs: 34, fat: 11, satfat: 9.6, sugar: 25, fibre: null, sodium: 70 }, pack: 500, grams: 500, url: 'https://www.aldi.com.au/product/food-envy-tiramisu' };
  const pack = (name: string) => ({ name, grams: 200, kcal: 620, packaged: true });
  const wrote = (o: unknown) => async () => new Response(JSON.stringify({ output: [{ type: 'web_search_call' }, { type: 'message', content: [{ type: 'output_text', text: JSON.stringify(o) }] }] }));
  const lines = async (r: Response) => (await r.text()).trim().split('\n\n').map((x) => JSON.parse(x.replace(/^data: /, '')));
  beforeEach(() => {
    service = says(JSON.stringify({ items: [{ name: 'Roti', grams: 80, kcal: 240 }, pack('Tiramisu')], note: '' }));
    page = wrote(PAGE);
  });
  it('come after the meal, which does not wait for them', async () => {
    let open!: () => void;
    const search = new Promise<void>((r) => (open = r));
    page = async () => (await search, wrote(PAGE)());
    const r = await post(start(), { text: 'roti and Aldi tiramisu', web: true }),
      reader = r.body!.getReader();
    const first = new TextDecoder().decode((await reader.read()).value);
    expect(JSON.parse(first.replace(/^data: /, ''))).toMatchObject({ web: [1], left: 2, items: [{ name: 'Roti' }, { name: 'Tiramisu', kcal: 620, from: 'estimate' }] });
    open();
    const next = JSON.parse(new TextDecoder().decode((await reader.read()).value).replace(/^data: /, ''));
    expect(next).toMatchObject({ i: 1, item: { name: 'Tiramisu', from: 'web', grams: 500, kcal: 1340, per100: { kcal: 268 }, url: PAGE.url } });
    expect((await reader.read()).done).toBe(true);
    expect([r.headers.get('Content-Type'), used]).toEqual(['text/event-stream', 1]);
  });
  it('are asked for with a web search, and the service is told to keep nothing', async () => {
    await lines(await post(start(), { text: 'Aldi tiramisu', web: true }));
    expect(lookups).toHaveLength(1);
    // Without tool_choice it may answer from memory: both searches for the owner's pizza were over in 3 to 4 s and found nothing.
    expect(lookups[0]).toMatchObject({ model: 'gpt-6-luna', store: false, tools: [{ type: 'web_search', search_context_size: 'low' }], tool_choice: 'required', reasoning: { effort: 'low' } });
    expect(lookups[0].input).toContain('Product: Tiramisu');
  });
  it('are looked for in the shops of the country the request comes from, and nothing nearer than that is told', async () => {
    await start()(new Request('https://x/ai-food', { method: 'POST', headers: { 'x-tester-code': CODE, 'cf-ipcountry': 'AU' }, body: JSON.stringify({ text: 'Aldi tiramisu', web: true }) })).then(lines);
    expect((lookups[0].tools as object[])[0]).toMatchObject({ user_location: { type: 'approximate', country: 'AU' } });
    for (const odd of ['XX', 'T1', 'nowhere']) await start()(new Request('https://x/ai-food', { method: 'POST', headers: { 'x-tester-code': CODE, 'cf-ipcountry': odd }, body: JSON.stringify({ text: 'Aldi tiramisu', web: true }) })).then((r) => r.text());
    expect(JSON.stringify(lookups.slice(1))).not.toContain('user_location');
  });
  it('are asked for once more in fewer words when the service does not take all of them', async () => {
    page = async () => (lookups.length === 1 ? new Response('{"error":{}}', { status: 400 }) : wrote(PAGE)());
    const out = await lines(await post(start(), { text: 'Aldi tiramisu', web: true }));
    expect(out[1].item.from).toBe('web');
    expect(lookups).toHaveLength(2);
    expect(lookups[1].tool_choice).toBeUndefined();
    expect(lookups[1].tools).toEqual([{ type: 'web_search', search_context_size: 'low' }]);
  });
  it('are not believed when the service made no search for its answer', async () => {
    page = async () => new Response(JSON.stringify({ output: [{ type: 'message', content: [{ text: JSON.stringify(PAGE) }] }] }));
    expect(await lines(await post(start(), { text: 'Aldi tiramisu', web: true }))).toHaveLength(1);
    expect(notes.at(-1)).toMatch(/^ai-food lookup ms=\d+ 200 not found searches=0 in=0 out=0$/);
  });
  it('keep the estimate when nothing is found, when the service cannot search, and when it breaks', async () => {
    for (const p of [wrote({ found: false }), async () => new Response('no such page', { status: 404 }), async () => Promise.reject(new Error('gone'))]) {
      page = p;
      used = 0;
      const out = await lines(await post(start(), { text: 'Aldi tiramisu', web: true }));
      expect(out).toHaveLength(1);
      expect(out[0].items[1].kcal).toBe(620);
    }
    expect(notes.filter((x) => x.includes('lookup')).map((x) => x.replace(/ms=\d+/, 'ms'))).toEqual(['ai-food lookup ms 200 not found searches=1 in=0 out=0', 'ai-food lookup ms 404', 'ai-food lookup ms Error']);
  });
  it('are at most three for a meal: a search costs far more than the meal', async () => {
    service = says(JSON.stringify({ items: ['A', 'B', 'C', 'D', 'E'].map(pack), note: '' }));
    const out = await lines(await post(start(), { text: 'five packs', web: true }));
    expect([out[0].web, lookups.length]).toEqual([[0, 1, 2], 3]);
  });
  it('are not looked up for an app that does not ask, nor for a meal without any, nor when the label was read', async () => {
    const r = await post(start(), { text: 'Aldi tiramisu' });
    expect(await r.json()).toMatchObject({ items: [{}, { kcal: 620 }] });
    service = says('{"items":[{"name":"Roti","grams":80,"kcal":240},{"name":"Tiramisu","grams":200,"kcal":536,"packaged":true,"from":"label"}],"note":""}');
    const plain = await post(start(), { text: 'roti', image: 'data:image/jpeg;base64,AAAA', web: true });
    expect(plain.headers.get('Content-Type')).toBe('application/json');
    expect(lookups).toHaveLength(0);
  });
});

// The owner's snack of 26 December 2026: the AI read the photo, named the food, gave no weight, and the app said that it could
// not work out how much it was. The barcode of the same pack was found at once.
describe('a food the AI names without its weight', () => {
  const SNACK = { name: 'Rokeby Protein Classic Vanilla Snack', kcal: 147, protein: 15, carbs: 15, fat: 3, portion: '1 tub', packaged: true, brand: 'Rokeby', packs: 1 };
  const answers = (...as: object[]) => {
    let n = 0;
    service = () => says(JSON.stringify(as[Math.min(n++, as.length - 1)]))();
  };
  it('is asked about once more, with what is missing, and is then there', async () => {
    answers({ items: [{ ...SNACK, grams: null }], note: 'A photo of the label gives the exact numbers.' }, { items: [{ ...SNACK, grams: 160 }], note: '' });
    const r = (await (await post(start(), { text: 'rokeby snack' })).json()) as { lost?: string[] };
    expect(r).toMatchObject({ items: [{ name: 'Rokeby Protein Classic Vanilla Snack', grams: 160, kcal: 147 }] });
    expect(r.lost).toBeUndefined();
    expect(asked).toHaveLength(2);
    expect((asked as { messages: { content: string }[] }[])[1].messages.slice(0, 2)).toEqual((asked as { messages: unknown[] }[])[0].messages);
    expect((asked as { messages: { content: string }[] }[])[1].messages[3].content).toMatch(/no usable grams or kcal for: Rokeby Protein Classic Vanilla Snack/);
    expect(notes.at(-1)).toMatch(/ asks=2$/);
    expect(used).toBe(1); // one meal, one of the day's logs
  });
  it('is asked about only once: still without one, the app is told its name', async () => {
    answers({ items: [{ ...SNACK, grams: 0 }], note: 'A photo of the label gives the exact numbers.' });
    const r = (await (await post(start(), { text: 'rokeby snack' })).json()) as { lost?: string[] };
    expect(asked).toHaveLength(2);
    expect(r).toMatchObject({ items: [], lost: ['Rokeby Protein Classic Vanilla Snack'], note: 'The AI saw Rokeby Protein Classic Vanilla Snack, but not how much it was. Type the amount below, like 160 g.' });
  });
  it('does not lose the rest of the meal when the second answer is worse or does not come', async () => {
    const both = { items: [{ name: 'Roti', grams: 80, kcal: 240 }, { ...SNACK, grams: null }], note: '' };
    let n = 0;
    for (const second of [says('sorry'), async () => new Response('busy', { status: 500 })]) {
      n = 0;
      used = 0;
      service = () => (n++ ? second() : says(JSON.stringify(both))());
      const r = (await (await post(start(), { text: 'roti and a snack' })).json()) as object;
      expect(r).toMatchObject({ items: [{ name: 'Roti' }], lost: [SNACK.name] });
    }
  });
});

// 25 December 2026: the AI service's web search answered without a search or not at all, four times out of four, and the person
// waited up to 24 seconds for it with every packaged food.
describe('an AI service that is busy for a moment', () => {
  const busyFor = (n: number, status: number, more: ResponseInit = {}) => {
    const ok = service;
    service = async () => (asked.length > n ? ok() : new Response('{"error":{"code":"rate_limit_exceeded"}}', { status, ...more }));
  };
  it.each([429, 500, 503])('is asked once more after %i, and nobody hears of it', async (status) => {
    busyFor(1, status, { headers: { 'retry-after': '0' } });
    expect((await post(start(), { text: 'roti' })).status).toBe(200);
    expect([asked.length, used]).toEqual([2, 1]);
  });
  it('is asked three times at most, and once when the account is out of credit', async () => {
    busyFor(9, 429, { headers: { 'retry-after': '0' } });
    expect((await post(start(), { text: 'roti' })).status).toBe(502);
    expect(asked).toHaveLength(3);
    asked.length = 0;
    service = async () => new Response('{"error":{"code":"insufficient_quota"}}', { status: 429 });
    await post(start(), { text: 'roti' });
    expect(asked).toHaveLength(1);
  });
});

describe('an AI service without a web search', () => {
  it('is not asked for one: a product that Open Food Facts does not have keeps its estimate at once', async () => {
    delete env.AI_WEB_SEARCH;
    service = says(JSON.stringify({ items: [{ name: 'Monarc Utopia Almond', grams: 75, kcal: 276, packaged: true, brand: 'Monarc' }], note: '' }));
    const r = await post(start(), { text: 'monarc', web: true });
    expect(await r.text()).toContain('Monarc Utopia Almond');
    expect([shelves.length, lookups.length]).toEqual([2, 0]);
  });
});

// The owner's ice cream of 26 December 2026: a clear label came back as an estimate, and the log said nothing of it.
describe('a photo of a label, and a correction', () => {
  const PHOTO = 'data:image/jpeg;base64,AAAA';
  it('is copied with instructions of its own, and the log says whether anything was read', async () => {
    service = says(JSON.stringify({ found: true, name: '', servings: 4, serving: { grams: 75, kcal: 276, protein: 2.5, carbs: 21.6, fat: 19.8 }, per100: { kcal: 368, protein: 3.3, carbs: 29.1, fat: 26.4 } }));
    const h = start(),
      r = await (await post(h, { text: 'Nutrition label of Ice cream. I ate 50 g.', image: PHOTO, label: true })).json();
    expect(r).toMatchObject({ items: [{ name: 'Ice cream', from: 'label', grams: 75, kcal: 276 }] });
    expect(JSON.stringify(asked[0])).toContain('You copy the nutrition panel');
    expect(notes.at(-1)).toMatch(/ label items=1$/);
    service = says('{"found":false}');
    expect(await (await post(h, { text: 'x', image: PHOTO, label: true })).json()).toMatchObject({ items: [] });
    expect(notes.at(-1)).toMatch(/ label items=0 asks=2$/);
    expect(notes.join()).not.toContain('Ice cream');
  });
  it('is a meal as ever without a photo', async () => {
    await post(start(), { text: 'dal', label: true });
    expect(JSON.stringify(asked[0])).toContain('You estimate meals');
  });
  it('goes with the answer it corrects, cut short and never as more than words', async () => {
    const h = start();
    await post(h, { text: 'I only had one bar', last: `Ice cream: 4 bars, 300 g${'!'.repeat(1900)}` });
    const said = (asked[0] as { messages: { content: string }[] }).messages[1].content;
    expect(said).toContain('Ice cream: 4 bars, 300 g');
    expect(said.length).toBeLessThan(1600);
    expect(notes.at(-1)).toMatch(/ fix items=1$/);
    await post(h, { text: 'dal', last: { a: 1 } });
    expect((asked[1] as { messages: { content: string }[] }).messages[1].content).toBe('Meal: dal');
  });
});

// Found on 23 December 2026: the owner's "Numero Uno pizza" was guessed at 350 g and 800 calories, and both web searches
// found nothing. Open Food Facts has it in six kinds, 410 g and up to 1,029 calories, and costs nothing to ask.
describe('a packaged food with a brand', () => {
  const lines = async (r: Response) => (await r.text()).trim().split('\n\n').map((x) => JSON.parse(x.replace(/^data: /, '')));
  const pizza = (code: string, product_name: string, kcal: number, carbs: number, scans: number) => ({ code, product_name, brands: ['xx:Italpizza'], categories_tags: ['en:pizzas'], product_quantity: '410', unique_scans_n: scans, nutriments: { 'energy-kcal_100g': kcal, proteins_100g: 10, carbohydrates_100g: carbs, fat_100g: 7.5, salt_100g: 0.92 } });
  const PIZZA = { name: 'Numero Uno Pizza', grams: 350, kcal: 800, protein: 36, carbs: 96, fat: 28, portion: '1 pizza', packaged: true, brand: 'Numero Uno', packs: 1 };
  const ask = async (text = 'Numero Uno pizza') => lines(await post(start(), { text, web: true }));
  beforeEach(() => {
    service = says(JSON.stringify({ items: [PIZZA], note: '' }));
    shelf = async () => new Response(JSON.stringify({ count: 2, hits: [pizza('8015673029885', 'La Numero Uno Salamino', 245, 29, 9), pizza('8015673028352', 'La Numero Uno Margherita', 207, 24, 40)] }));
  });
  it('gets the numbers of its pack from Open Food Facts, without a search that costs money', async () => {
    const out = await ask();
    expect(out[1]).toMatchObject({ i: 0, item: { name: 'Numero Uno Pizza', from: 'web', grams: 410, kcal: 848.7, protein: 41, product: 'Italpizza La Numero Uno Margherita', url: 'https://world.openfoodfacts.org/product/8015673028352', kinds: [{ kind: 'Margherita' }, { kind: 'Salamino' }] } });
    expect(lookups).toHaveLength(0);
    expect(notes.at(-1)).toMatch(/^ai-food product ms=\d+ 200 of=2 fit=2$/);
  });
  it('is named there by its brand and name only, by a program that does not say whose it is', async () => {
    await ask('Numero Uno pizza at my mother’s place');
    expect(shelves).toEqual([{ q: 'numero uno pizza', headers: { 'user-agent': 'food-log/1.0' } }]);
  });
  it('is looked for on the web when it is not there, or Open Food Facts does not answer', async () => {
    for (const s of [async () => new Response('{"hits":[]}'), async () => new Response('busy', { status: 503 }), async () => new Response('<html>'), async () => Promise.reject(new TypeError('gone'))]) {
      shelf = s;
      [used, lookups] = [0, []];
      expect(await ask()).toHaveLength(1);
      expect(lookups).toHaveLength(1);
    }
    expect(notes.filter((x) => x.includes('product')).map((x) => x.replace(/ms=\d+/, 'ms'))).toEqual(['ai-food product ms 200 of=0 fit=0 200 of=0 fit=0', 'ai-food product ms 503', 'ai-food product ms 200 SyntaxError', 'ai-food product ms TypeError']);
  });
  it('does not wait for it longer than 5 s', async () => {
    vi.useFakeTimers();
    // The real one keeps its own time, which a test cannot move on.
    const limit = vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
      const c = new AbortController();
      setTimeout(() => c.abort(), ms);
      return c.signal;
    });
    try {
      shelf = () => new Promise(() => {});
      const res = post(start(), { text: 'Numero Uno pizza', web: true }).then(lines);
      await vi.advanceTimersByTimeAsync(4900);
      expect(lookups).toHaveLength(0);
      await vi.advanceTimersByTimeAsync(200);
      expect(lookups).toHaveLength(1);
      expect(await res).toHaveLength(1);
    } finally {
      limit.mockRestore();
      vi.useRealTimers();
    }
  });
  it('is not looked for at all without a brand, or when the person gave its calories', async () => {
    service = says(JSON.stringify({ items: [{ ...PIZZA, name: 'Frozen pizza', brand: '' }], note: '' }));
    expect((await post(start(), { text: 'frozen pizza', web: true })).headers.get('Content-Type')).toBe('application/json');
    service = says(JSON.stringify({ items: [PIZZA], note: '' }));
    const r = await (await post(start(), { text: 'Numero Uno pizza 900 calories 40 g protein', web: true })).json();
    expect(r.items[0]).toMatchObject({ kcal: 900, protein: 40, said: ['kcal', 'protein'], from: 'estimate' });
    expect([shelves.length, lookups.length]).toEqual([0, 0]);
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
