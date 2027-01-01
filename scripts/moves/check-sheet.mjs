// The sheet for whoever checks the movements, a trainer or a physio: node scripts/moves/check-sheet.mjs OUT.pdf. Start and end of each, what the app
// says about it, and room for an answer. The numbers are those that film.mjs -n writes on a film.
import { open } from './page.mjs';
import { writeFileSync } from 'node:fs';

const { page, end } = await open(),
  html = await page.evaluate(async () => {
    const { LIB } = await import('/src/data/workouts.ts'),
      { factsOf } = await import('/src/data/moves.ts'),
      { esc } = await import('/src/util.ts'),
      row = ([k, x], i) => `<section><img src="/src/moves/pairs/${k}.webp"><div><h2>${i + 1}. ${esc(x.n)}</h2><p class="m">${esc(x.m)}${factsOf(k).gear.length ? `. With: ${esc(factsOf(k).gear.join(', '))}` : ''}</p><ol>${x.c.map((c) => `<li>${esc(c)}</li>`).join('')}</ol><p class="a"><i></i>Right <i></i>Change:<b></b></p></div></section>`;
    return `<h1>Are these movements right?</h1><p>An app shows people how to do each exercise with the figure below, left the start and right the end. Please look at each as if a beginner copied it: the back, the knees, the feet, the elbows, how deep and how far, and the words beside it. Tick Right, or write what to change.</p><p class="who">Name and work<b></b>Date<b class="d"></b></p>${Object.entries(LIB).map(row).join('')}`;
  });
await page.evaluate((html) => {
  document.head.insertAdjacentHTML('beforeend', `<style>
    @page{size:A4;margin:11mm 11mm 10mm} body{background:#fff!important;color:#111;font:9.5pt/1.35 sans-serif} h1{font-size:19pt;margin:0 0 2mm} h2{font-size:12pt;margin:0} p{margin:0 0 2mm}
    section{display:flex;gap:5mm;padding:2.5mm 0;border-top:.3mm solid #bbb;break-inside:avoid} img{width:90mm;height:45mm;border-radius:2mm;flex:none} section div{flex:1;display:flex;flex-direction:column}
    .m{color:#555;margin:0 0 1mm} ol{margin:0;padding-left:5mm} .a{margin:auto 0 0;display:flex;align-items:flex-end} i{display:inline-block;width:4mm;height:4mm;border:.3mm solid #111;margin:0 1.5mm 0 0} .a i:nth-of-type(2){margin-left:4mm}
    b{flex:1;border-bottom:.3mm solid #111;margin-left:2mm;height:5mm} .who{display:flex;align-items:flex-end;margin:3mm 0 4mm} .who b{margin-right:6mm} .who .d{flex:none;width:35mm;margin-right:0}</style>`);
  document.body.innerHTML = html;
}, html);
await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth));
// As they are the pictures make a file of 19 MB, too large to send around.
await page.evaluate(() => {
  for (const i of document.images) {
    const c = Object.assign(document.createElement('canvas'), { width: 1000, height: 500 }),
      x = c.getContext('2d');
    x.fillStyle = '#18191a';
    x.fillRect(0, 0, 1000, 500);
    x.drawImage(i, 0, 0, 1000, 500);
    i.src = c.toDataURL('image/jpeg', 0.85);
  }
});
await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth));
writeFileSync(process.argv[2], await page.pdf({ preferCSSPageSize: true, printBackground: true }));
await end();
