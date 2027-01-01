// Every exercise at a few moments, in numbers: the bones of both halves and everything around. For work/touch.py
import { createServer } from 'vite'; import { writeFileSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../', import.meta.url)), s = await createServer({ root, configFile: false, logLevel: 'error', server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', optimizeDeps: { noDiscovery: true }, cacheDir: `${process.env.TMPDIR ?? '/tmp'}/look-cache-d${process.pid}` });
const B = await s.ssrLoadModule('/src/moves/bones.ts'), M = await s.ssrLoadModule('/src/moves/motions.ts'), P = await s.ssrLoadModule('/src/moves/play.ts'), R = await s.ssrLoadModule('/src/moves/props.ts');
const out = {}, meshes = {}, only = process.argv.slice(3);
for (const [n, m] of Object.entries(M.MOTION)) {
  if (only.length && !only.includes(n)) continue; const all = P.repMs(m), ts = []; let t = 0; ts.push(0); for (const [, ms, wait] of m.beat) { ts.push(t + ms / 2, t + ms + 1); t += ms + wait; }
  out[n] = [...new Set(ts.filter((x) => x < all))].map((ms) => { const k = P.keyAt(m, ms), l = B.pose(k), r = k.other ? B.pose({ ...k, ...k.other }) : l; const puts = R.putsOf(m, k, l, r).map((p) => { meshes[p.mesh] ??= (({ v, f }) => ({ v, f }))(R.meshOf(p.mesh)); return { mesh: p.mesh, at: p.at, turn: p.turn ?? [0, 0, 0, 1], size: p.size ?? [1, 1, 1], side: p.side ?? 1 }; }); return { ms, roll: m.roll ?? null, l: Array.from(B.duals(l.bones, new Float32Array(208))), r: Array.from(B.duals(r.bones, new Float32Array(208))), puts, pts: l.pts }; });
}
writeFileSync(process.argv[2], JSON.stringify({ out, meshes })); await s.close();
