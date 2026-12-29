// To look at exercises while they are written: node scripts/moves/look.mjs [-o FILE] [-t 0,1] [-y 0,-60] [-s 420x480] KEY...
// One row for each exercise; -t the moments (0 the first pose, 1 the second, 0.5 half way there), -y turns him from where he is looked at.
import { writeFileSync } from 'node:fs';
import { open } from './page.mjs';

const opt = { o: 'look.png', t: '0,0.5,1', y: '0', s: '420x480', c: '0' },
  keys = [];
for (let i = 2; i < process.argv.length; i++) if (/^-[otysc]$/.test(process.argv[i])) opt[process.argv[i][1]] = process.argv[++i]; else keys.push(process.argv[i]); // prettier-ignore
const { page, end } = await open();
const url = await page.evaluate(
  async ({ keys, t, y, w, h, c }) => {
    const all = keys.length ? keys : window.keys(),
      row = t.length * y.length,
      cols = c || row,
      n = all.length * row,
      out = Object.assign(document.createElement('canvas'), { width: w * cols, height: h * Math.ceil(n / cols) }),
      x = out.getContext('2d');
    x.fillStyle = '#141516';
    x.fillRect(0, 0, out.width, out.height);
    x.font = '600 15px sans-serif';
    let i = 0;
    for (const k of all)
      for (const by of y)
        for (const at of t) {
          const X = (i % cols) * w,
            Y = Math.floor(i++ / cols) * h;
          x.drawImage(await window.shot(k, window.when(k, at), w, h, by), X, Y);
          x.fillStyle = '#bbb';
          x.fillText(`${k} ${at}${by ? ` turned ${by}` : ''}`, X + 8, Y + 18);
        }
    return out.toDataURL('image/png');
  },
  { keys, t: opt.t.split(',').map(Number), y: opt.y.split(',').map(Number), w: +opt.s.split('x')[0], h: +opt.s.split('x')[1], c: +opt.c },
);
writeFileSync(opt.o, Buffer.from(url.split(',')[1], 'base64'));
await end();
