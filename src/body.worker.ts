// Reads the body of "Muscles this week" away from the page, so that nothing on the screen waits for it (src/body3d.ts asks for it).
// The files are made by scripts/muscles_3d/pack.py: one half of the body, every row of numbers as steps from the one before.

export interface BodyHalf {
  /** 20 bytes a point: place (3 x int16), part, how far in from its edge, direction (3 x int16), soft shadow, furrow, across and along its fibres (2 x int16). */
  points: ArrayBuffer;
  faces: ArrayBuffer;
}

/** Bytes of one point. */
export const SIZE = 20;

export function readBody(b: Uint8Array): BodyHalf {
  let at = 0;
  const next = () => {
    let x = 0,
      s = 0,
      c: number;
    do {
      c = b[at++];
      x |= (c & 127) << s;
      s += 7;
    } while (c > 127);
    return x;
  };
  const n = next(),
    m = next(),
    points = new ArrayBuffer(n * SIZE),
    i16 = new Int16Array(points),
    u8 = new Uint8Array(points),
    w = SIZE / 2;
  const row = (put: (i: number, v: number) => void) => {
    for (let i = 0, v = 0; i < n; i++) {
      const d = next();
      v += d & 1 ? -((d + 1) >> 1) : d >> 1;
      put(i, v);
    }
  };
  for (const k of [0, 1, 2]) row((i, v) => (i16[i * w + k] = v));
  const ox = new Int16Array(n);
  row((i, v) => (ox[i] = v));
  // The direction comes folded onto a square (an octahedron), in thousandths.
  row((i, v) => {
    let x = ox[i] / 1000,
      y = v / 1000;
    const z = 1 - Math.abs(x) - Math.abs(y);
    if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
    const l = 32767 / Math.hypot(x, y, z);
    i16[i * w + 4] = x * l;
    i16[i * w + 5] = y * l;
    i16[i * w + 6] = z * l;
  });
  for (const [k, by] of [
    [6, 1],
    [7, 2],
    [14, 2],
    [15, 4],
  ])
    row((i, v) => (u8[i * SIZE + k] = v * by));
  for (const k of [8, 9]) row((i, v) => (i16[i * w + k] = v));
  const faces = new Uint32Array(m * 3);
  for (let i = 0, top = 0; i < faces.length; i++) {
    const back = next();
    faces[i] = back ? top - back : top++;
  }
  return { points, faces: faces.buffer };
}

if (typeof document === 'undefined' && typeof self !== 'undefined')
  self.onmessage = async (e: MessageEvent<string>) => {
    const say = self.postMessage as (m: unknown, t?: Transferable[]) => void;
    try {
      const r = await fetch(e.data);
      if (!r.ok) throw new Error(String(r.status));
      const body = readBody(new Uint8Array(await r.arrayBuffer()));
      say(body, [body.points, body.faces]);
    } catch {
      say(null);
    }
  };
