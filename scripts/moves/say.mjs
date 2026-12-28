// The numbers of an exercise, pose by pose: node scripts/moves/say.mjs KEY... Joints in decimetres, angles in degrees, and by how much a hand or a
// foot misses its place (over 0.1: the arm or leg is too short, or folded too far, for where it is asked to be).
import { createServer } from 'vite';
import { root } from './page.mjs';

const server = await createServer({ root, logLevel: 'error', server: { middlewareMode: true, hmr: false, watch: null }, cacheDir: `${process.env.TMPDIR ?? '/tmp'}/look-cache` }),
  { MOTION } = await server.ssrLoadModule('/src/moves/motions.ts'),
  { pose, dist, sub, dot, len } = await server.ssrLoadModule('/src/moves/bones.ts');
const angle = (a, b, c) => Math.round((Math.acos(Math.max(-1, Math.min(1, dot(sub(a, b), sub(c, b)) / len(sub(a, b)) / len(sub(c, b))))) * 180) / Math.PI),
  f = (p) => `${p.map((x) => x.toFixed(2)).join(' ')}`;
for (const k of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(MOTION))
  MOTION[k].keys.forEach((key, i) => {
    for (const [side, q] of [['', key], ...(key.other ? [[' other side', { ...key, ...key.other }]] : [])]) {
      const p = pose(q).pts,
        hand = dist(p.grip, q.grip),
        foot = dist(p.ankle, [q.foot.x, q.foot.y, q.foot.z]);
      console.log(`${k} ${i}${side}: shoulder ${f(p.shoulder)} | elbow ${f(p.elbow)} | wrist ${f(p.wrist)} | grip ${f(p.grip)}${q.on || q.arm ? '' : hand > 0.1 ? ` MISSES ${hand.toFixed(2)}` : ''} | knee ${f(p.knee)} | ankle ${f(p.ankle)}${foot > 0.1 && !q.leg ? ` MISSES ${foot.toFixed(2)}` : ''} | head ${f(p.head)}
    angles: elbow ${angle(p.shoulder, p.elbow, p.wrist)}, knee ${angle(p.hip, p.knee, p.ankle)}, hip ${angle(p.shoulder, p.hip, p.knee)}, arm from body ${angle(p.elbow, p.shoulder, p.hip)}`);
    }
  });
await server.close();
