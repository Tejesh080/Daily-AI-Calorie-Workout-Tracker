// How the AI test sets (ai.eval.ts for meals, workouts.eval.ts for workouts) talk to the real AI: the request the Edge Function makes, with
// the key and the address named as in Supabase. Without them nothing is sent and every case is skipped.
import type { AiBody } from '../supabase/functions/ai-food/sanitize';

export const BASE = (process.env.ELEVENVOICE_BASE_URL ?? '').replace(/\/+$/, '');
export const KEY = BASE && (process.env.ELEVENVOICE_API_KEY_FOR_GPT ?? '');

/** One exchange with the AI, kept for the report: what was sent and every word that came back. */
export interface Talk { ask: string; reply: string; s: number }

/** Seconds to wait each time the service is busy: nobody is waiting for a test, and a question turned away says nothing about the answers. */
const WAITS = [3, 8, 20, 40];

/** One request as the Edge Function makes it, tried twice, and more often while the service is busy. Returns the model's text, and keeps the exchange. */
export async function send(body: AiBody, log: Talk[]): Promise<string> {
  const t0 = performance.now();
  const user = body.messages[body.messages.length - 1].content;
  const ask = `${typeof user === 'string' ? user : `${(user as { text?: string }[])[0]?.text ?? ''} [with the photo]`}`;
  let last = '',
    waits = 0;
  for (let tries = 0; tries < 2; tries++) {
    try {
      const res = await fetch(`${BASE}/chat/completions`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${KEY}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(90_000) });
      if (!res.ok) {
        last = `provider ${res.status}: ${(await res.text()).slice(0, 200)}`;
        if ((res.status === 429 || res.status >= 500) && waits < WAITS.length) {
          const s = WAITS[waits++];
          await new Promise((ok) => setTimeout(ok, Math.max(s, Math.min(60, Number(res.headers.get('retry-after')) || 0)) * 1000));
          tries = waits < WAITS.length ? -1 : 0; // after the longest wait, once more
        }
        continue;
      }
      const out = await res.json();
      const ch = out?.choices?.[0];
      const text = `${String(ch?.message?.content ?? '')}${ch?.finish_reason && ch.finish_reason !== 'stop' ? ` [finish: ${ch.finish_reason}]` : ''}`;
      log.push({ ask, reply: text, s: (performance.now() - t0) / 1000 });
      return text;
    } catch (e) {
      last = String(e);
    }
  }
  log.push({ ask, reply: `NO ANSWER: ${last}`, s: (performance.now() - t0) / 1000 });
  throw new Error(last);
}

/** Runs cases a few at a time, and gives the results in the order of the cases. */
export async function few<C, R>(cases: readonly C[], run: (c: C) => Promise<R>, at = 4): Promise<R[]> {
  const out: R[] = new Array(cases.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: at }, async () => {
      while (next < cases.length) {
        const i = next++;
        out[i] = await run(cases[i]);
      }
    }),
  );
  return out;
}
