// A film of exercises: node scripts/moves/film.mjs OUT.mp4 [-r REPS] [-s 720x900] [-y FROM,TO] [-n] KEY... (needs ffmpeg). -y turns him while he moves, -n writes the number and the name on it.
import { spawn } from 'node:child_process';
import { open } from './page.mjs';

const keys = [],
  opt = { r: '2', s: '720x900', y: '0,0' };
for (let i = 3; i < process.argv.length; i++) if (process.argv[i] === '-n') opt.n = 1; else if (/^-[rsy]$/.test(process.argv[i])) opt[process.argv[i][1]] = process.argv[++i]; else keys.push(process.argv[i]); // prettier-ignore
const [w, h] = opt.s.split('x').map(Number),
  [from, to] = opt.y.split(',').map(Number),
  FPS = 30,
  { page, end } = await open(),
  ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', process.argv[2]], { stdio: ['pipe', 'inherit', 'inherit'] });
for (const k of keys) {
  const long = (await page.evaluate((k) => window.rep(k), k)) * Number(opt.r),
    n = Math.round((long / 1000) * FPS);
  for (let i = 0; i < n; i += 15) {
    const shots = await page.evaluate(
      async ({ k, i, n, w, h, FPS, from, to, name }) => {
        const out = document.createElement('canvas'),
          x = out.getContext('2d'),
          all = [];
        [out.width, out.height] = [w, h];
        for (let j = i; j < Math.min(n, i + 15); j++) {
          x.fillStyle = '#141516';
          x.fillRect(0, 0, w, h);
          x.drawImage(await window.shot(k, (j / FPS) * 1000, w, h, from + ((to - from) * j) / n), 0, 0);
          if (name) [x.fillStyle, x.font] = ['#fff', `600 ${w / 22}px sans-serif`], x.fillText(window.named(k), w / 24, h - w / 24);
          all.push(out.toDataURL('image/jpeg', 0.95).split(',')[1]);
        }
        return all;
      },
      { k, i, n, w, h, FPS, from, to, name: opt.n },
    );
    for (const s of shots) ff.stdin.write(Buffer.from(s, 'base64'));
  }
}
ff.stdin.end();
await new Promise((r) => ff.on('close', r));
await end();
