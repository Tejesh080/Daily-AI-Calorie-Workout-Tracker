// New people signing in while iOS looks at the link back from Google as well, at different moments around the phone's own visit
// (world.mjs). Everybody has to get in. EVERY=1 has iOS look at each new try too: some then have to tap the button once more.
import { world, ok, done } from './world.mjs';
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), w = await world(), times = [-40, -3, 0, 3, 10, 25, 40, 60, 80, 100, 130, 160, 210, 400], again = [];
for (const [i, preview] of times.entries()) {
  const who = `p${i}@example.com`, A = await w.iphone('safari', { preview, every: !!process.env.EVERY, people: [who] }), from = w.log.length;
  const settled = async () => { for (let k = 0; k < 60; k++) { if ((await A.session().catch(() => null)) === who) return true; if (/Couldn’t sign in/.test(await A.text('#view').catch(() => ''))) return false; await wait(100); } return false; };
  await A.open(); let taps = 0, is = false;
  while (!is && taps < (process.env.EVERY ? 6 : 1)) { await A.tap('[data-act="signin"]'); await A.tap('[data-act="signinok"]', 50); await A.google(); taps++; is = await settled(); }
  const visits = w.log.slice(from).filter((x) => /callback/.test(x)).length; if (visits > 2) again.push(preview);
  ok(is && !A.errors.length, `link opened again after ${preview} ms: in after ${taps} tap${taps > 1 ? 's' : ''}, ${visits} visits`, [await A.toast(), A.errors]); await A.ctx.close();
}
console.log('The app had to try again by itself at', again.join(', ') || 'none of them', 'ms'); await w.end(); done();
