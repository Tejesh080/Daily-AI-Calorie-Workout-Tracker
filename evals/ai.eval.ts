// Runs the AI test set (evals/cases.ts) against the real AI, the way the app uses it: the same request as the
// Edge Function, the same cleaning of the answer, and the app's own sums for what it would show. Needs the key and the
// address of the AI service, named as in Supabase; without them every case is skipped. Run with `npm run eval`.
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { setDB } from '../src/foods';
import { val } from '../src/nutrients';
import { aiRow, rowVec } from '../src/ai';
import { SYSTEM_PROMPT, lookupBody, readLabel, readMeal, type AiBody, type AiItem, type AiReply } from '../supabase/functions/ai-food/sanitize';
import { CASES, type Case } from './cases';
import { gate, score, type Got } from './score';

const BASE = (process.env.ELEVENVOICE_BASE_URL ?? '').replace(/\/+$/, '');
const KEY = BASE && (process.env.ELEVENVOICE_API_KEY_FOR_GPT ?? '');

setDB(JSON.parse(readFileSync(new URL('../public/foods.json', import.meta.url), 'utf8')));

const dataUrl = (file: string) => `data:image/jpeg;base64,${readFileSync(new URL(`./images/${file}`, import.meta.url)).toString('base64')}`;

/** One exchange with the AI, kept for the report: what was sent and every word that came back. */
interface Talk { ask: string; reply: string; s: number }

/** One request as the Edge Function makes it, tried twice. Returns the model's text, and keeps the exchange. */
async function send(body: AiBody, log: Talk[]): Promise<string> {
  const t0 = performance.now();
  const user = body.messages[body.messages.length - 1].content;
  const ask = `${typeof user === 'string' ? user : `${(user as { text?: string }[])[0]?.text ?? ''} [with the photo]`}`;
  let last = '';
  for (let tries = 0; tries < 2; tries++) {
    try {
      const res = await fetch(`${BASE}/chat/completions`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${KEY}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(90_000) });
      if (!res.ok) {
        last = `provider ${res.status}: ${(await res.text()).slice(0, 200)}`;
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

/** What the app would show for an answer: the totals of every item, using the app's own rows and sums. */
function shown(reply: AiReply, grams?: number): Got {
  const rows = reply.items.map((it) => ({ ...aiRow(it), ...(grams && { g: grams }) }));
  const sum = (k: 'kcal' | 'protein' | 'carbs' | 'fat' | 'sodium') => rows.reduce((t, r) => t + val(rowVec(r), k), 0);
  return { kcal: sum('kcal'), protein: sum('protein'), carbs: sum('carbs'), fat: sum('fat'), sodium: sum('sodium'), label: rows.length > 0 && rows.every((r) => r.it.from === 'label'), items: rows.length };
}

interface Result { c: Case; pass: boolean; hard: boolean; got: Got | null; why: string[]; s: number; log: Talk[] }

async function run(c: Case): Promise<Result> {
  const log: Talk[] = [];
  const t0 = performance.now();
  const secs = () => (performance.now() - t0) / 1000;
  try {
    const model = process.env.AI_MODEL || undefined,
      image = c.image ? dataUrl(c.image) : undefined;
    const reply = c.label ? await readLabel(c.text, image!, (b) => send(b, log), model) : await readMeal(c.text.trim(), image, (b) => send(b, log), model, c.last);
    if (!reply) return { c, pass: false, hard: !!c.hard, got: null, why: ['answer could not be read'], s: secs(), log };
    const got = shown(reply, c.grams);
    const r = score(got, c.want);
    return { c, pass: r.pass, hard: !!c.hard, got, why: r.why, s: secs(), log };
  } catch (e) {
    return { c, pass: false, hard: !!c.hard, got: null, why: [`no answer: ${String(e).slice(0, 80)}`], s: secs(), log };
  }
}

/** Runs cases a few at a time, in the order given. */
async function all(cases: Case[], at = 4): Promise<Result[]> {
  const out: Result[] = new Array(cases.length);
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

function report(results: Result[]) {
  const g = gate(results);
  const row = (r: Result) =>
    `| ${r.pass ? 'pass' : 'FAIL'}${r.hard ? ' (hard)' : ''} | ${r.c.id} | ${r.got ? Math.round(r.got.kcal) : '-'} | ${r.c.want.kcal} | ${r.s.toFixed(1)} s | ${r.why.join('; ') || ''} |`;
  const fence = (t: string) => `\n\`\`\`\n${t.replace(/```/g, "'''")}\n\`\`\`\n`;
  const talk = (r: Result) =>
    `<details><summary>${r.pass ? 'pass' : 'FAIL'}: ${r.c.id}</summary>\n\nRight answer: ${r.c.want.kcal} kcal (${r.c.source})\n${r.log.map((t, i) => `\n**${i + 1}. Sent** (${t.s.toFixed(1)} s):${fence(t.ask)}**Reply:**${fence(t.reply)}`).join('')}\n</details>`;
  const md = [
    `## AI test set: ${g.passed} of ${g.total} right${g.hardFails ? `, ${g.hardFails} hard case${g.hardFails === 1 ? '' : 's'} failed` : ''}: ${g.ok ? 'OK to merge' : 'NOT OK to merge'}`,
    '',
    '| Result | Case | kcal shown | kcal right | Time | What was off |',
    '| --- | --- | --- | --- | --- | --- |',
    ...results.map(row),
    '',
    '### What the AI was sent and what it replied',
    '',
    `The instructions sent with every meal (SYSTEM_PROMPT in supabase/functions/ai-food/sanitize.ts):${fence(SYSTEM_PROMPT)}`,
    ...results.map(talk),
    '',
  ].join('\n');
  writeFileSync(new URL('./report.md', import.meta.url), md);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
  console.log(md.split('### What the AI')[0]);
  // What was said where it went wrong, for whoever reads only the log.
  for (const r of results.filter((x) => !x.pass)) console.log(`${r.c.id}\n${r.log.map((t) => `> ${t.ask}\n< ${t.reply}`).join('\n')}`);
  return g;
}

/** One search of the AI service's own web tool, timed: whether it answers at all, and whether it searched. Not a case. */
async function webSearch() {
  const it = { name: 'Rokeby Protein Vanilla', brand: 'Rokeby', portion: '1 tub', grams: 160 } as AiItem,
    t0 = performance.now(),
    s = () => `${((performance.now() - t0) / 1000).toFixed(1)} s`;
  try {
    const res = await fetch(`${BASE}/responses`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${KEY}` }, body: JSON.stringify(lookupBody(it, 'Rokeby Protein Vanilla, 1 tub', process.env.AI_MODEL || undefined, 'AU')), signal: AbortSignal.timeout(100_000) });
    const text = await res.text(),
      out = JSON.parse(text) as { output?: { type?: string }[]; error?: unknown };
    return `status ${res.status} after ${s()}, parts: ${(out.output ?? []).map((o) => o.type).join(', ') || 'none'}, error: ${JSON.stringify(out.error ?? null).slice(0, 200)}`;
  } catch (e) {
    return `no answer after ${s()}: ${(e as Error).name}`;
  }
}

describe('the AI test set', () => {
  it.skipIf(!KEY || !process.env.EVAL_WEB)('says whether the web search of the AI service works', async () => {
    console.log(`WEB SEARCH: ${await webSearch()}`);
  });

  it.skipIf(!KEY)('answers well enough for the change to go in', async () => {
    const g = report(await all(CASES));
    expect(g.hardFails, 'hard cases (labels) that failed').toBe(0);
    expect(g.passed, `cases right out of ${g.total} (70% needed)`).toBeGreaterThanOrEqual(Math.ceil(g.total * 0.7));
  });
});
