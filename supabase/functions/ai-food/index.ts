// ai-food: turns a meal description or photo into food items with portions.
// Checks that the caller is signed in, takes one use from today's allowance, then asks the AI service. Who is signed in has
// AI_FREE_DAILY a day (default 10), and all of them together AI_FREE_ALL (default 200), so that no day costs more than that;
// Pro has AI_DAILY_CAP. 0 switches either off.
// Only the description or photo is sent there: never the user's name, email, id or body data. For a packaged product the
// AI had to guess, its name goes to Open Food Facts (product.ts), and if it is not there to the AI service's web search
// with the country the request comes from.
// Secrets (set in Supabase, never in the app): ELEVENVOICE_API_KEY_FOR_GPT and ELEVENVOICE_BASE_URL, the key and the
// address of a service that answers as OpenAI's chat completions do. Optional: AI_MODEL, AI_DAILY_CAP (default 30), and
// AI_WEB_SEARCH=1 for a service that has a web search of its own.
// A tester can be let in without an account by a code: set the AI_TESTER_CODE secret (12 characters
// or more) and enter the same code in the app. Testers share one daily allowance, AI_TESTER_DAILY_CAP (default 40).
// The same function reads a workout told in one's own words, when the app asks with `workout` (workout.ts): one use of the same allowance.
// Nothing is loaded from outside: with supabase-js for three small calls, the first meal in a while waited seconds more.
import { findProducts, productUrls } from './product.ts';
import { MODEL, TESTER_REFUSED, checkInput, cleanCode, extractJson, lookupBody, lookupText, readLabel, readMeal, sanitizeLookup, searchesIn, testerCheck, toLookUp, withPage, type AiBody, type AiItem, type Page } from './sanitize.ts';
import { sanitizeWorkout, workoutBody } from './workout.ts';

const CAP = Number(Deno.env.get('AI_DAILY_CAP') ?? 30);
/**
 * Whether the AI service can search the web. The one in use since 23 December 2026 cannot: asked to, it answered after 8 to 17 s
 * without a search, or not at all within 24 s, and the person waited for that with every packaged food.
 */
const WEB = Deno.env.get('AI_WEB_SEARCH') === '1';
const FREE_CAP = Number(Deno.env.get('AI_FREE_DAILY') ?? 10);
const FREE_ALL = Number(Deno.env.get('AI_FREE_ALL') ?? 200);
const TESTER_CAP = Number(Deno.env.get('AI_TESTER_DAILY_CAP') ?? 40);
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-tester-code',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  // The browser asks before the first request, and then not again for as long as it keeps the answer.
  'Access-Control-Max-Age': '86400',
};
/** The AI service said no. `why` is for the owner, when only the owner can put it right; empty when it may pass. */
class Refused extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly why: string,
  ) {
    super(`provider ${status}${code ? ` ${code}` : ''}`);
  }
}
const unknownModel = (status: number, code: string) => status === 404 || code === 'model_not_found';
const whyRefused = (status: number, code: string, model: string) =>
  status === 402 || /insufficient\w*quota/.test(code)
    ? 'The AI account has run out of credit. Add some there. Search works meanwhile.'
    : unknownModel(status, code)
      ? `The AI service has no model called ${model}. Save the name of one it has in Supabase as AI_MODEL. Search works meanwhile.`
      : status === 401 || status === 403
        ? 'The AI service does not accept the key saved in Supabase. Search works meanwhile.'
        : '';
/** The service's own short words for a refusal: its code, such as insufficient_quota, and the option it is about. Its sentences are left out: they may quote the meal. */
async function refusal(res: Response): Promise<{ code: string; about: string }> {
  const e = (await res.json().catch(() => null))?.error,
    word = (x: unknown) => (typeof x === 'string' && /^\w{1,60}$/.test(x) ? x : '');
  return { code: word(e?.code), about: word(e?.param) || word(e?.code) || '?' };
}
/**
 * The same request for a model that does not take every option. Without a word about thinking these models think at length
 * before they answer, so a little of it is asked for before the options are left out altogether.
 */
const plainer = (b: AiBody): AiBody[] => [b, { ...b, reasoning_effort: 'low' }, { model: b.model, messages: b.messages }];
/** Writes the names of the models the service has into the log, for the owner to choose from. Asking for them is free. */
async function logModels(base: string, headers: Record<string, string>) {
  try {
    const out = await (await fetch(`${base}/models`, { headers, signal: AbortSignal.timeout(5000) })).json();
    console.error('ai-food models:', out.data.map((m: { id: string }) => m.id).join(' ').slice(0, 2000));
  } catch {
    /* it does not say */
  }
}
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

/** One call to this project's own database functions, with the key only the server has. */
async function rpc(name: string, args: object = {}): Promise<unknown> {
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!res.ok) throw new Error(`database ${res.status}`);
  return res.json().catch(() => null);
}
/** The address of the AI service. */
const aiBase = () => cleanCode(Deno.env.get('ELEVENVOICE_BASE_URL')).replace(/\/+$/, '');
/**
 * Opens the connections a meal needs, for when the app wakes the function before the meal is there (wakeAi() in
 * src/ai.ts). The function runs near the person and the database is in Mumbai: from Australia the first call took 1.7 s
 * and the next one 0.45 s. It reads one number and changes nothing; the AI service is only greeted, without the key.
 */
async function openUp() {
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    signal = AbortSignal.timeout(4000);
  const db = async () => (await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/ai_tester_usage?select=n&limit=1`, { signal, headers: { apikey: key, Authorization: `Bearer ${key}` } })).text();
  await Promise.allSettled([db(), ...(aiBase().startsWith('https://') ? [fetch(aiBase(), { method: 'HEAD', signal })] : [])]);
}
/** The id of the signed-in person a request comes from, or null. */
async function whoAsks(auth: string): Promise<string | null> {
  const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/user`, { headers: { apikey: Deno.env.get('SUPABASE_ANON_KEY')!, Authorization: auth } }).catch(() => null);
  return res?.ok ? ((await res.json().catch(() => null))?.id ?? null) : null;
}

/** The country a request comes from, in two letters, as the network in front of the function writes it. Empty when it does not know. */
const countryOf = (req: Request) => (/^(?!XX|T1)[A-Z]{2}$/.exec(req.headers.get('cf-ipcountry') ?? '') ?? [''])[0];

/** The products of Open Food Facts a food can be. Asking is free, and whatever goes wrong there are none. */
async function onTheShelf(it: AiItem, country: string): Promise<Page[]> {
  const from = Date.now(),
    signal = AbortSignal.timeout(5000);
  let kinds: Page[] = [],
    how = '';
  for (const url of productUrls(it)) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'food-log/1.0' }, signal });
      how += ` ${res.status}`;
      if (!res.ok) break;
      const found = findProducts(await res.json(), it, country);
      kinds = found.kinds;
      how += ` of=${found.of} fit=${found.fit}`;
    } catch (e) {
      how += ` ${(e as Error).name}`;
      break;
    }
    if (kinds.length) break;
  }
  if (how) console.log(`ai-food product ms=${Date.now() - from}${how}`);
  return kinds;
}

/**
 * An answer in parts, "data: {...}" each: the meal at once, then every packaged food as its page is found. The person
 * checks the meal meanwhile, and one that is not found keeps its estimate.
 */
function inParts(meal: object, more: Promise<object | null>[]): Response {
  const enc = new TextEncoder(),
    part = (x: object) => enc.encode(`data: ${JSON.stringify(x)}\n\n`);
  const body = new ReadableStream({
    async start(c) {
      try {
        c.enqueue(part(meal));
        await Promise.all(more.map((m) => m.then((x) => x && c.enqueue(part(x)))));
        c.close();
      } catch {
        /* the app has gone */
      }
    },
  });
  return new Response(body, { headers: { ...CORS, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform' } });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply(405, { error: 'method' });

  const auth = req.headers.get('Authorization') ?? '';
  // A tester code stands in for a signed-in Pro user. A code that is sent but wrong is refused outright.
  // The reason is given so the owner can tell a missing or short secret from a mistyped code; it reveals only
  // whether tester codes are switched on, never anything about the code itself.
  const code = req.headers.get('x-tester-code');
  const check = code ? testerCheck(code, Deno.env.get('AI_TESTER_CODE')) : null;
  const tester = check === 'ok';
  if (check && check !== 'ok') return reply(401, { error: 'signin', message: TESTER_REFUSED[check] });
  let userId: string | null = null;
  if (!tester) {
    userId = await whoAsks(auth);
    if (!userId) return reply(401, { error: 'signin', message: 'Sign in to use AI logging' });
  }
  let cap = tester ? TESTER_CAP : CAP;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return reply(400, { error: 'input', message: 'Send a description or a photo' });
  }
  const bad = checkInput(body);
  if (bad) {
    if (body && typeof body === 'object' && !Object.keys(body).length) await openUp();
    return reply(400, { error: 'input', message: bad });
  }
  const { text, image, web, label, last, workout } = body as { text?: string | null; image?: string | null; web?: unknown; label?: unknown; last?: unknown; workout?: unknown };
  const training = workout === true;
  if (training && !text?.trim()) return reply(400, { error: 'input', message: 'Say what you did' });
  // A cap of 0 (or one that is not a number) switches AI logging off: ai_take() lets the first use of a day through
  // whatever the cap is, so it is refused here.
  if (!(cap > 0)) return reply(503, { error: 'off', message: 'AI logging is switched off for now' });

  const t0 = Date.now();
  let used: number;
  try {
    used = Number(await (tester ? rpc('ai_take_tester', { p_cap: cap }) : rpc('ai_take', { p_user: userId, p_cap: cap })));
    // Not Pro: one of the free ones.
    if (used === -1) used = Number(await rpc('ai_take_free', { p_user: userId, p_cap: (cap = FREE_CAP), p_all: FREE_ALL }));
  } catch (e) {
    console.error('ai-food', String(e).slice(0, 200));
    return reply(500, { error: 'server', message: 'The AI didn’t answer. Try again, or search instead.' });
  }
  const t1 = Date.now();
  if (used === -3) return reply(429, { error: 'limit', message: FREE_CAP > 0 && FREE_ALL > 0 ? 'So many people used AI logging today that it has reached its limit. It starts again at midnight in India. Search works meanwhile.' : 'AI logging is switched off for now. Search works meanwhile.', left: 0 });
  if (used === -2) return reply(429, { error: 'limit', message: `You’ve used today’s ${cap} AI log${cap === 1 ? '' : 's'}. They reset at midnight.`, left: 0 });

  const key = cleanCode(Deno.env.get('ELEVENVOICE_API_KEY_FOR_GPT'));
  const base = aiBase();
  const model = cleanCode(Deno.env.get('AI_MODEL')) || MODEL;
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` };
  const refund = () => (tester ? rpc('ai_refund_tester') : rpc('ai_refund', { p_user: userId })).catch(() => {});
  if (!key || !base.startsWith('https://')) {
    await refund();
    return reply(503, { error: 'off', message: 'AI logging is not switched on yet' });
  }
  // Whether the AI wrote an answer. It is paid for whatever is in it, so it counts: words made to bring back an answer
  // that cannot be read would otherwise get past the daily limit.
  let paid = false;
  // Where the time went, for the log: numbers and short words only, never the meal.
  let took = '',
    asks = 0;
  try {
    // One request, cut off after 40 s: photos have taken 24 s, and an answer that is cut off is still paid for. With
    // the 5 and 24 s of looking a food up after it this stays within the 70 s the app waits (src/ai.ts).
    const call = async (body: AiBody) => {
      const ctl = new AbortController();
      // A meal that is asked about once more (readMeal()) has to be done in the same time as one that is not.
      const timer = setTimeout(() => ctl.abort(), Math.max(1000, 40_000 - (asks++ ? Date.now() - t1 : 0)));
      const ask = (b: object) => fetch(`${base}/chat/completions`, { method: 'POST', signal: ctl.signal, headers, body: JSON.stringify(b) });
      try {
        let res!: Response, no = { code: '', about: '' };
        const refused: string[] = [];
        let sent = body;
        for (const b of plainer(body)) {
          res = await ask((sent = b));
          if (res.ok) break;
          no = await refusal(res);
          if (res.status !== 400) break;
          refused.push(no.about);
        }
        // Too many at once, or a hiccup of the service: gone a moment later, and the person was told to try again.
        for (const wait of [1.2, 2.5]) {
          if (res.ok || (res.status !== 429 && res.status < 500) || whyRefused(res.status, no.code, model) || Date.now() - t1 > 10_000) break;
          await new Promise((ok) => setTimeout(ok, Math.min(3, Number(res.headers.get('retry-after') ?? wait) || 0) * 1000));
          res = await ask(sent);
          if (!res.ok) no = await refusal(res);
        }
        if (!res.ok) throw new Refused(res.status, no.code, whyRefused(res.status, no.code, model));
        paid = true;
        const out = await res.json(),
          u = out?.usage;
        const name = /^[\w.:/-]{1,60}$/.test(out?.model ?? '') ? out.model : model;
        // `api` is the service's own clock, when it tells: the rest of `ai` was spent waiting. An answer that does not
        // say what it used came another way, so the names of its parts are written down.
        const holds = u ? '' : ` holds=${Object.keys(out ?? {}).filter((k) => /^\w{1,30}$/.test(k)).join()}`;
        took = `photo=${Math.round((image?.length ?? 0) / 1024)} api=${Number(res.headers.get('openai-processing-ms') ?? 0)} model=${name} in=${Number(u?.prompt_tokens ?? 0)} out=${Number(u?.completion_tokens ?? 0)} think=${Number(u?.completion_tokens_details?.reasoning_tokens ?? 0)}${refused.length ? ` refused=${refused.join()}` : ''}${holds}`;
        return String(out?.choices?.[0]?.message?.content ?? '');
      } catch (e) {
        if ((e as Error).name === 'AbortError') paid = true; // cut off while it was writing
        throw e;
      } finally {
        clearTimeout(timer);
      }
    };
    if (training) {
      const ask = workoutBody(text!.trim(), model, typeof last === 'string' ? last : ''),
        told = sanitizeWorkout(extractJson(await call(ask)));
      if (!told) throw new Error('unreadable answer');
      console.log(`ai-food ms take=${t1 - t0} ai=${Date.now() - t1} ${took} workout moves=${told.moves.length} others=${told.others.length}`);
      return reply(200, { ...told, left: Math.max(0, cap - used) });
    }
    const pack = label === true && !!image,
      clean = pack ? await readLabel(text?.trim() ?? '', image!, call, model) : await readMeal(text?.trim() ?? '', image ?? undefined, call, model, typeof last === 'string' ? last : '');
    if (!clean) throw new Error('unreadable answer');
    console.log(`ai-food ms take=${t1 - t0} ai=${Date.now() - t1} ${took} ${pack ? 'label' : last ? 'fix' : 'meal'} items=${clean.items.length}${clean.lost ? ` lost=${clean.lost.length}` : ''}${asks > 1 ? ` asks=${asks}` : ''}`);
    const meal = { ...clean, left: Math.max(0, cap - used) },
      find = web === true ? toLookUp(clean.items) : [];
    if (!find.length) return reply(200, meal);
    const country = countryOf(req);
    /** The page of one food, from the service's own web search. */
    const onTheWeb = async (it: AiItem): Promise<Page | null> => {
      const from = Date.now(),
        signal = AbortSignal.timeout(24_000),
        full = lookupBody(it, text?.trim() ?? '', model, country);
      let page: Page | null = null,
        how: string;
      try {
        let res!: Response;
        // A service that does not take every option is asked again with what every one takes.
        for (const b of [full, { ...full, tools: [{ type: 'web_search', search_context_size: 'low' }], tool_choice: undefined }]) {
          res = await fetch(`${base}/responses`, { method: 'POST', headers, body: JSON.stringify(b), signal });
          if (res.status !== 400) break;
        }
        how = String(res.status);
        if (res.ok) {
          const out = await res.json(),
            searches = searchesIn(out);
          // An answer without a search came out of the model's memory: no page was read, whatever address it names.
          if (searches) page = sanitizeLookup(extractJson(lookupText(out)));
          how += ` ${page ? 'found' : 'not found'} searches=${searches} in=${Number(out?.usage?.input_tokens ?? 0)} out=${Number(out?.usage?.output_tokens ?? 0)}`;
        }
      } catch (e) {
        how = (e as Error).name;
      }
      console.log(`ai-food lookup ms=${Date.now() - from} ${how}`);
      return page;
    };
    // One food: the shelf first, which is free, then the web. Whatever goes wrong, the estimate stays.
    const lookUp = async (i: number): Promise<{ i: number; item: AiItem } | null> => {
      const it = clean.items[i],
        kinds = await onTheShelf(it, country),
        page = kinds[0] ?? (WEB ? await onTheWeb(it) : null);
      return page && { i, item: { ...withPage(it, page), ...(kinds.length > 1 ? { kinds } : {}) } };
    };
    return inParts({ ...meal, web: find }, find.map(lookUp));
  } catch (e) {
    if (!paid) await refund();
    console.error('ai-food', String(e).slice(0, 200));
    // No credit left, a key it does not take, a model it does not have: "Try again" could never help, so the app is told
    // that AI logging is off. A tester hears why, because only the owner can put it right; anyone else need not know.
    if (e instanceof Refused && e.why) {
      if (unknownModel(e.status, e.code)) await logModels(base, headers);
      return reply(503, { error: 'off', message: tester ? e.why : 'AI logging is off for now. Search works as usual.' });
    }
    return reply(502, { error: 'provider', message: training ? 'Couldn’t read that workout right now. Try again.' : 'Couldn’t read that meal right now. Try again, or search instead.' });
  }
});
