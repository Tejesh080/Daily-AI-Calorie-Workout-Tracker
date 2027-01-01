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

/** The light body with what lets it move: its skin is whole under the arms, and each point follows up to four bones (src/moves/bones.ts). */
export interface Skin extends BodyHalf {
  /** 8 bytes a point: four bones, then how much each of them pulls, 255 together. */
  bones: ArrayBuffer;
}

/** `b` is man-bones.bin (scripts/muscles_3d/move/ship.py): only what the body does not have by itself. */
export function readSkin(b: Uint8Array, body: BodyHalf): Skin {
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
  /** Steps from one number to the next; a step of nothing is followed by how many more of them come. */
  const row = (n: number, put: (i: number, v: number) => void) => {
    for (let i = 0, v = 0; i < n; ) {
      const d = next();
      v += d & 1 ? -((d + 1) >> 1) : d >> 1;
      put(i++, v);
      if (!d) for (let k = next(); k > 0; k--) put(i++, v);
    }
  };
  const base = next(),
    more = next(),
    m = next(),
    n = base + more,
    points = new ArrayBuffer(n * SIZE),
    u8 = new Uint8Array(points),
    i16 = new Int16Array(points),
    w = SIZE / 2;
  if (body.points.byteLength !== base * SIZE) throw new Error('another body');
  u8.set(new Uint8Array(body.points));
  for (const k of [0, 1, 2]) row(more, (i, v) => (i16[(base + i) * w + k] = v));
  for (const k of [4, 5, 6]) row(more, (i, v) => (i16[(base + i) * w + k] = Math.max(-127, Math.min(127, v)) * 256));
  row(more, (i, v) => (u8[(base + i) * SIZE + 6] = v + 16)); // a muscle as any other, and 16 says that it is new
  for (const k of [8, 9]) row(more, (i, v) => (i16[(base + i) * w + k] = v));
  // How many rows in from the edge it hangs on (0 to 18): the farther in, the more it lies in the shade. 200 and more is far from any border.
  row(more, (i, v) => ([u8[(base + i) * SIZE + 7], u8[(base + i) * SIZE + 14], u8[(base + i) * SIZE + 15]] = [200 + v, 215 - v * 8, 0]));
  const old = new Uint32Array(body.faces),
    faces = new Uint32Array(old.length + m * 3),
    bones = new ArrayBuffer(n * 8),
    q = new Uint8Array(bones);
  faces.set(old);
  row(m * 3, (i, v) => (faces[old.length + i] = base + v));
  for (const k of [0, 1, 2, 3]) row(n, (i, v) => (q[i * 8 + k] = v));
  for (const k of [5, 6, 7]) row(n, (i, v) => (q[i * 8 + k] = v));
  for (let i = 0; i < q.length; i += 8) q[i + 4] = 255 - q[i + 5] - q[i + 6] - q[i + 7];
  return { points, faces: faces.buffer, bones };
}

if (typeof document === 'undefined' && typeof self !== 'undefined')
  self.onmessage = async (e: MessageEvent<string[]>) => {
    const say = self.postMessage as (m: unknown, t?: Transferable[]) => void;
    try {
      const body = await readFiles(e.data);
      say(body, 'bones' in body ? [body.points, body.faces, (body as Skin).bones] : [body.points, body.faces]);
    } catch {
      say(null);
    }
  };

/** The body from its file, or from two: with its bones. */
export async function readFiles([body, bones]: string[]): Promise<BodyHalf | Skin> {
  const get = async (url: string) => {
      const r = await fetch(url);
      if (!r.ok) throw new Error(String(r.status));
      return new Uint8Array(await r.arrayBuffer());
    },
    [a, b] = await Promise.all([get(body), bones ? get(bones) : null]),
    half = readBody(a);
  return b ? readSkin(b, half) : half;
}
