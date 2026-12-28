// The privacy policy: one source, docs/privacy-policy.md, and two copies made from it, docs/PRIVACY.md and
// public/privacy.html (the page Google Play links to). Run `npm run privacy` after a change; tests/privacy.test.ts
// fails when a copy is behind.
//
// Lines between {accounts} and {end} belong to the policy only once Google sign-in is on (GOOGLE_WEB_CLIENT_ID in
// src/config.ts), lines after {no accounts} only until then, and lines after {workouts} only once a workout can be told in one's own words
// (TELL_IS_ON there): the policy says what the app does, not what it will do. `node scripts/privacy.mjs --accounts` prints the version
// with accounts, to read it before that day.
import { readFileSync, writeFileSync } from 'node:fs';

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\[([^\]]+)\]\(((?:https|mailto):[^)]+)\)/g, '<a href="$2">$1</a>');

export function policy(source, accounts, workouts = false) {
  let show = true;
  const lines = source.split('\n').filter((l) => {
    const mark = /^\{(no accounts|accounts|workouts|end)\}$/.exec(l)?.[1];
    if (mark) show = mark === 'end' || (mark === 'workouts' ? workouts : (mark === 'accounts') === accounts);
    return !mark && show;
  });
  // A paragraph written on two lines, because one of them is only in one version, is still one paragraph.
  const md = lines.join('\n').replace(/\n{3,}/g, '\n\n').replace(/([^\n])\n(?=[^\n#-])/g, '$1 ');
  const blocks = md.trim().split(/\n\n/).map((b) => {
    if (b.startsWith('# ')) return `<h1>${inline(b.slice(2))}</h1>`;
    if (b.startsWith('## ')) return `<h2>${inline(b.slice(3))}</h2>`;
    if (b.startsWith('- ')) return `<ul>${b.split('\n').map((l) => `<li>${inline(l.slice(2))}</li>`).join('')}</ul>`;
    return `<p>${inline(b)}</p>`;
  });
  return { md, html: `${HEAD}<body><main><p><a href="./">Back to the app</a></p>${blocks.join('')}</main></body></html>\n` };
}

const HEAD = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Cals and Reps privacy policy</title>
<style>:root{color-scheme:light dark}body{margin:0;font:17px/1.6 system-ui,sans-serif;background:light-dark(#fff,#0f1114);color:light-dark(#14161a,#f1f2ef)}main{max-width:680px;margin:0 auto;padding:32px 20px 60px}h1{font-size:32px;line-height:1.15}h2{font-size:21px;margin-top:28px}a{color:light-dark(#2f5fd0,#9db8ff)}</style></head>
`;

if (process.argv[1]?.endsWith('privacy.mjs')) {
  const source = readFileSync('docs/privacy-policy.md', 'utf8');
  if (process.argv.includes('--accounts')) process.stdout.write(policy(source, true).md);
  else {
    const config = readFileSync('src/config.ts', 'utf8'),
      p = policy(source, !!/GOOGLE_WEB_CLIENT_ID = '([^']*)'/.exec(config)[1], /TELL_IS_ON = true/.test(config));
    writeFileSync('docs/PRIVACY.md', p.md);
    writeFileSync('public/privacy.html', p.html);
  }
}
