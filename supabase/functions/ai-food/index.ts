// ai-food: turns a meal description or photo into food items with portions.
// Checks the caller is signed in and has Pro, takes one use from today's allowance, then asks DeepSeek.
// Only the description or photo is sent to DeepSeek: never the user's name, email, id or body data.
// Secrets (set in Supabase, never in the app): DEEPSEEK_API_KEY. Optional: AI_DAILY_CAP (default 30).
// Until sign-in and billing exist, a tester can be let in with a code: set the AI_TESTER_CODE secret (12 characters
// or more) and enter the same code in the app. Testers share one daily allowance, AI_TESTER_DAILY_CAP (default 40).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { TESTER_REFUSED, checkInput, readMeal, testerCheck, type AiBody } from './sanitize.ts';

const CAP = Number(Deno.env.get('AI_DAILY_CAP') ?? 30);
const TESTER_CAP = Number(Deno.env.get('AI_TESTER_DAILY_CAP') ?? 40);
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-tester-code',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
/** What DeepSeek refuses until the owner does something, whoever asks. */
const REFUSED: Record<string, string> = {
  'provider 402': 'The DeepSeek account has run out of credit. Add some there. Search works meanwhile.',
  'provider 401': 'DeepSeek does not accept the key saved in Supabase. Search works meanwhile.',
};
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

  const key = Deno.env.get('DEEPSEEK_API_KEY');
  const refund = () => (tester ? admin.rpc('ai_refund_tester') : admin.rpc('ai_refund', { p_user: userId }));
  if (!key) {
    await refund();
    return reply(503, { error: 'off', message: 'AI logging is not switched on yet' });
  }
  // Whether DeepSeek wrote an answer. It is paid for whatever is in it, so it counts: words made to bring back an answer
  // that cannot be read would otherwise get past the daily limit.
  let paid = false;
  try {
    // One request to DeepSeek, cut off after a while: 25 s for the meal, up to 35 s more for a lookup online.
    const call = async (body: AiBody) => {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), body.tools ? 35_000 : 25_000);
      try {
        const res = await fetch('https://api.deepseek.com/chat/completions', {
          method: 'POST',
          signal: ctl.signal,
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
          body: JSON.stringify(body),
        });
        if (!res.ok) throw new Error(`provider ${res.status}`);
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
    const clean = await readMeal(text?.trim() ?? '', image ?? undefined, call);
    if (!clean) throw new Error('unreadable answer');
    return reply(200, { ...clean, left: Math.max(0, cap - Number(used)) });
  } catch (e) {
    if (!paid) await refund();
    console.error('ai-food', String(e).slice(0, 200));
    // No credit left on the DeepSeek account, or a key it does not take: "Try again" could never help, so the app is told
    // that AI logging is off. A tester hears why, because only the owner can put it right; anyone else need not know.
    const why = REFUSED[(e as Error).message];
    if (why) return reply(503, { error: 'off', message: tester ? why : 'AI logging is off for now. Search works as usual.' });
    return reply(502, { error: 'provider', message: 'Couldn’t read that meal right now. Try again, or search instead.' });
  }
});
