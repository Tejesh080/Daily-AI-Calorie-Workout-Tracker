// ai-food: turns a meal description or photo into food items with portions.
// Checks the caller is signed in and has Pro, takes one use from today's allowance, then asks the AI service.
// Only the description or photo is sent there: never the user's name, email, id or body data.
// Secrets (set in Supabase, never in the app): ELEVENVOICE_API_KEY_FOR_GPT and ELEVENVOICE_BASE_URL, the key and the
// address of a service that answers as OpenAI's chat completions do. Optional: AI_MODEL, AI_DAILY_CAP (default 30).
// Until sign-in and billing exist, a tester can be let in with a code: set the AI_TESTER_CODE secret (12 characters
// or more) and enter the same code in the app. Testers share one daily allowance, AI_TESTER_DAILY_CAP (default 40).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { MODEL, TESTER_REFUSED, checkInput, cleanCode, readMeal, testerCheck, type AiBody } from './sanitize.ts';

const CAP = Number(Deno.env.get('AI_DAILY_CAP') ?? 30);
const TESTER_CAP = Number(Deno.env.get('AI_TESTER_DAILY_CAP') ?? 40);
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-tester-code',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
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
/** The service's own short code for a refusal, such as insufficient_quota. Its sentences are left out: they may quote the meal. */
async function refusalCode(res: Response): Promise<string> {
  const code = (await res.json().catch(() => null))?.error?.code;
  return typeof code === 'string' && /^\w{1,60}$/.test(code) ? code : '';
}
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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply(405, { error: 'method' });

  const url = Deno.env.get('SUPABASE_URL')!;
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
    const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
    const { data: who } = await userClient.auth.getUser();
    if (!who?.user) return reply(401, { error: 'signin', message: 'Sign in to use AI logging' });
    userId = who.user.id;
  }
  const cap = tester ? TESTER_CAP : CAP;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return reply(400, { error: 'input', message: 'Send a description or a photo' });
  }
  const bad = checkInput(body);
  if (bad) return reply(400, { error: 'input', message: bad });
  const { text, image } = body as { text?: string | null; image?: string | null };
  // A cap of 0 (or one that is not a number) switches AI logging off: ai_take() lets the first use of a day through
  // whatever the cap is, so it is refused here.
  if (!(cap > 0)) return reply(503, { error: 'off', message: 'AI logging is switched off for now' });

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: used, error } = tester ? await admin.rpc('ai_take_tester', { p_cap: cap }) : await admin.rpc('ai_take', { p_user: userId, p_cap: cap });
  if (error) return reply(500, { error: 'server', message: 'The AI didn’t answer. Try again, or search instead.' });
  if (used === -1) return reply(402, { error: 'pro', message: 'AI logging is part of Cals and Reps Pro' });
  if (used === -2) return reply(429, { error: 'limit', message: `You’ve used today’s ${cap} AI log${cap === 1 ? '' : 's'}. They reset at midnight.`, left: 0 });

  const key = cleanCode(Deno.env.get('ELEVENVOICE_API_KEY_FOR_GPT'));
  const base = cleanCode(Deno.env.get('ELEVENVOICE_BASE_URL')).replace(/\/+$/, '');
  const model = cleanCode(Deno.env.get('AI_MODEL')) || MODEL;
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` };
  const refund = () => (tester ? admin.rpc('ai_refund_tester') : admin.rpc('ai_refund', { p_user: userId }));
  if (!key || !base.startsWith('https://')) {
    await refund();
    return reply(503, { error: 'off', message: 'AI logging is not switched on yet' });
  }
  // Whether the AI wrote an answer. It is paid for whatever is in it, so it counts: words made to bring back an answer
  // that cannot be read would otherwise get past the daily limit.
  let paid = false;
  try {
    // One request, cut off after 25 s.
    const call = async (body: AiBody) => {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 25_000);
      const ask = (b: object) => fetch(`${base}/chat/completions`, { method: 'POST', signal: ctl.signal, headers, body: JSON.stringify(b) });
      try {
        let res = await ask(body);
        // Another model may not know one of the options (no thinking, JSON only). It can do without: the prompt asks for JSON too.
        if (res.status === 400) res = await ask({ model: body.model, messages: body.messages });
        if (!res.ok) {
          const code = await refusalCode(res);
          throw new Refused(res.status, code, whyRefused(res.status, code, model));
        }
        paid = true;
        const out = await res.json();
        return String(out?.choices?.[0]?.message?.content ?? '');
      } catch (e) {
        if ((e as Error).name === 'AbortError') paid = true; // cut off while it was writing
        throw e;
      } finally {
        clearTimeout(timer);
      }
    };
    const clean = await readMeal(text?.trim() ?? '', image ?? undefined, call, model);
    if (!clean) throw new Error('unreadable answer');
    return reply(200, { ...clean, left: Math.max(0, cap - Number(used)) });
  } catch (e) {
    if (!paid) await refund();
    console.error('ai-food', String(e).slice(0, 200));
    // No credit left, a key it does not take, a model it does not have: "Try again" could never help, so the app is told
    // that AI logging is off. A tester hears why, because only the owner can put it right; anyone else need not know.
    if (e instanceof Refused && e.why) {
      if (unknownModel(e.status, e.code)) await logModels(base, headers);
      return reply(503, { error: 'off', message: tester ? e.why : 'AI logging is off for now. Search works as usual.' });
    }
    return reply(502, { error: 'provider', message: 'Couldn’t read that meal right now. Try again, or search instead.' });
  }
});
