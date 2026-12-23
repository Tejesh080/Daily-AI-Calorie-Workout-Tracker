import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultState } from '../src/state';
import { today } from '../src/util';
import { standIn } from './page';

// Barcodes on an iPhone. Found on 23 December 2026 on a friend's phone: Safari has no barcode reader of its own, so the
// app only offered to type the number. It brings one along now (src/scan.ts), loaded only where the browser has none.
const page = standIn();
const iphone = { standalone: false, maxTouchPoints: 5 };
let wanted: MediaTrackConstraints | undefined, zoomed: unknown[], cams: { live: boolean }[], inView: string | undefined, most: number | undefined;
let load: () => Promise<void>;
const getUserMedia = async (c: { video: MediaTrackConstraints }) => {
  const cam = { live: true };
  wanted = c.video;
  cams.push(cam);
  const track = { stop: () => void (cam.live = false), getCapabilities: () => (most ? { zoom: { min: 1, max: most } } : {}), applyConstraints: async (x: unknown) => void zoomed.push(x) };
  return { getTracks: () => [track], getVideoTracks: () => [track] };
};
let app: typeof import('../src/app');
let food: typeof import('../src/views/food');
let scan: typeof import('../src/scan');
beforeAll(async () => {
  vi.stubGlobal('navigator', { ...iphone, mediaDevices: { getUserMedia } });
  vi.stubGlobal('fetch', async () => ({ ok: false, status: 404, json: async () => ({}) }));
  app = await import('../src/app');
  food = await import('../src/views/food');
  scan = await import('../src/scan');
});
const run = (ms = 0) => vi.advanceTimersByTimeAsync(ms);
const box = () => page.byId('scanbox')!.innerHTML || page.html();
beforeEach(() => {
  vi.useFakeTimers();
  app.closeSheet();
  app.setState(defaultState());
  [wanted, zoomed, cams, inView, most] = [undefined, [], [], undefined, undefined];
  load = async () => {};
  food.scanner.from = async () => ({ ...scan, prepare: () => load(), read: async () => inView });
});
afterEach(() => {
  app.closeSheet();
  vi.useRealTimers();
});

describe('a browser without a barcode reader of its own', () => {
  const WA = WebAssembly;
  afterEach(() => {
    vi.stubGlobal('WebAssembly', WA);
    vi.stubGlobal('navigator', { ...iphone, mediaDevices: { getUserMedia } });
  });
  it('says "Scan barcode" when it can run ours, and "Type barcode" when it cannot', () => {
    expect(food.barcodeWay()).toBe('Scan barcode');
    vi.stubGlobal('navigator', iphone); // no camera to be had
    expect(food.barcodeWay()).toBe('Type barcode');
    vi.stubGlobal('navigator', { ...iphone, mediaDevices: { getUserMedia } });
    // A browser that refuses such code under a security policy, and an iPhone in Lockdown Mode, which has none of it.
    vi.stubGlobal('WebAssembly', { Module: class { constructor() { throw new Error('refused'); } } }); // prettier-ignore
    expect(food.barcodeWay()).toBe('Type barcode');
    vi.stubGlobal('WebAssembly', undefined);
    expect(food.barcodeWay()).toBe('Type barcode');
  });
  it('looks up the pack in view, and says it is getting ready until it can read', async () => {
    let ready = () => {};
    load = () => new Promise((done) => (ready = done));
    food.openScan('b', today());
    await run(100);
    expect(box()).toContain('Getting the scanner ready…');
    inView = '8901234567890';
    await run(1000);
    expect(page.byId('fmsg')!.innerHTML).toBe('');
    ready();
    await run(300);
    expect(page.byId('scansay')!.textContent).toBe('Hold the barcode a hand’s length away.');
    expect(page.byId('fmsg')!.innerHTML).toContain('No product found for 8901234567890.');
    app.closeSheet();
    expect(cams.map((c) => c.live)).toEqual([false]);
  });
  it('asks for a sharp picture and comes closer by zooming: the newest iPhones see nothing sharp from near', async () => {
    most = 10;
    food.openScan('b', today());
    await run(300);
    expect(wanted).toMatchObject({ facingMode: 'environment', width: { ideal: 1920 } });
    expect(zoomed).toEqual([{ advanced: [{ zoom: 2 }] }]);
    app.closeSheet();
    most = undefined; // before iOS 17 there is no zoom, and the scanner works without it
    food.openScan('b', today());
    await run(300);
    expect(zoomed).toHaveLength(1);
  });
  it('that cannot load ours says so, stops the camera, and tries again the next time', async () => {
    load = () => Promise.reject(new Error('offline'));
    food.openScan('b', today());
    await run(300);
    expect(box()).toContain('The scanner couldn’t be loaded. Check your connection, or type the number under the barcode instead.');
    expect(cams.map((c) => c.live)).toEqual([false]);
    app.closeSheet();
    load = async () => {};
    inView = '8901234567890';
    food.openScan('b', today());
    await run(600);
    expect(page.byId('fmsg')!.innerHTML).toContain('No product found for 8901234567890.');
  });
  it('does nothing more once the sheet was closed while it was loading', async () => {
    let ready = () => {};
    load = () => new Promise((done) => (ready = done));
    food.openScan('b', today());
    await run(100);
    app.closeSheet();
    ready();
    inView = '8901234567890';
    await run(2000);
    expect(cams.map((c) => c.live)).toEqual([false]);
    expect(app.sheet).toBeNull();
  });
});

// The reader itself, on barcodes drawn here as a camera sees them.
const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const ORDER = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
const R = L.map((s) => [...s].map((c) => (c === '1' ? '0' : '1')).join('')),
  G = R.map((s) => [...s].reverse().join(''));
const bars = (c: string) => '101' + [...c.slice(1, 7)].map((d, i) => (ORDER[+c[0]][i] === 'L' ? L : G)[+d]).join('') + '01010' + [...c.slice(7)].map((d) => R[+d]).join('') + '101';
/** A picture with the barcode in its middle, its bars `m` pixels wide, turned by `deg`; or with none. */
function photo(code: string | null, m = 2, deg = 0): ImageData {
  const [width, height] = [640, 480],
    data = new Uint8ClampedArray(width * height * 4).fill(210),
    b = code ? bars(code) : '',
    a = (deg * Math.PI) / 180;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const u = (x - width / 2) * Math.cos(a) + (y - height / 2) * Math.sin(a) + (b.length * m) / 2,
        v = (y - height / 2) * Math.cos(a) - (x - width / 2) * Math.sin(a);
      if (Math.abs(v) < 60 && b[Math.floor(u / m)] === '1') data.fill(45, (y * width + x) * 4, (y * width + x) * 4 + 3);
    }
  return { data, width, height, colorSpace: 'srgb' } as ImageData;
}
describe('the reader', () => {
  const files: string[] = [];
  beforeAll(async () => {
    vi.stubGlobal('fetch', async (url: string) => {
      files.push(url);
      return new Response(readFileSync('node_modules/zxing-wasm/dist/reader/zxing_reader.wasm'));
    });
    await scan.prepare();
  });
  it('comes from our own address, once', async () => {
    await scan.prepare();
    expect(files).toHaveLength(1);
    expect(files[0]).toMatch(/zxing_reader[^/]*\.wasm/);
    expect(files[0]).not.toMatch(/^https?:/);
  });
  it.each([0, 12, 90, 180])('reads a barcode turned by %i degrees', async (deg) => {
    expect(await scan.readCode(photo('8901725133979', 2, deg))).toBe('8901725133979');
  });
  it('gives an American code its 12 digits, as Android does', async () => {
    expect(await scan.readCode(photo('0074827512344'))).toBe(undefined); // the last digit does not fit the others
    expect(await scan.readCode(photo('0012345678905'))).toBe('012345678905');
  });
  it('reads nothing where there is no barcode', async () => {
    expect(await scan.readCode(photo(null))).toBeUndefined();
  });
  it('looks at the part of the picture that is on the screen', () => {
    expect(scan.onScreen(1080, 1920)).toEqual([0, 555, 1080, 810]); // held upright
    expect(scan.onScreen(1920, 1080)).toEqual([240, 0, 1440, 1080]); // held sideways
  });
});

describe('what the app may load', () => {
  it('has the licences of the reader with it, as they ask, and a way back from them: the Home Screen of an iPhone has none', () => {
    const text = readFileSync('public/licences.html', 'utf8');
    expect(text).toContain('<a href="./">Back to the app</a>');
    // A long address in it made the page wider than a phone, and its dark blue link could not be read on a dark page.
    expect(text).toContain('overflow-wrap:anywhere');
    for (const f of ['public/licences.html', 'public/privacy.html']) expect(readFileSync(f, 'utf8')).toMatch(/[}]a\{color:light-dark\(#2f5fd0,#[0-9a-f]{6}\)\}/);
    for (const x of ['Copyright (c) 2023 Ze-Zheng Wu', 'zxing-cpp', 'TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION']) expect(text).toContain(x);
  });
  it('fetches the reader only when a scan begins, never with the app', () => {
    for (const f of ['src/main.ts', 'src/views/food.ts']) expect(readFileSync(f, 'utf8')).not.toMatch(/from '(\.\.?\/)+scan'|from 'zxing-wasm/);
    expect(readFileSync('src/main.ts', 'utf8')).not.toContain('/scan');
  });
});
