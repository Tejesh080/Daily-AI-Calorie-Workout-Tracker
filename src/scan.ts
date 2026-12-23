import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import file from 'zxing-wasm/reader/zxing_reader.wasm?url';
import { timeLimit } from './util';

// A barcode reader of our own, for browsers that have none: Safari on an iPhone, Firefox. It reads the camera's picture
// on the phone and sends nothing anywhere. It is about 400 KB, so it is loaded when a scan begins and never before
// (startScan() in src/views/food.ts); looking a pack up needs a connection anyway.

let ready: Promise<unknown> | null = null;
/** Fetches the reader and makes it ready. A try that failed is forgotten, so the next scan tries again. */
export const prepare = () =>
  (ready ??= (async () => {
    const res = await fetch(file, { signal: timeLimit(30_000) });
    if (!res.ok) throw new Error(`Barcode reader: ${res.status}`);
    await prepareZXingModule({ overrides: { wasmBinary: await res.arrayBuffer() }, fireImmediately: true });
  })().catch((e) => {
    ready = null;
    throw e;
  }));

/** The number of the barcode in a picture. An American code is written with 12 digits, as Android's own reader does. */
export async function readCode(img: ImageData): Promise<string | undefined> {
  const found = await readBarcodes(img, { formats: ['EAN-13', 'EAN-8', 'UPC-A', 'UPC-E'], tryInvert: false, maxNumberOfSymbols: 1 });
  return found[0]?.text.replace(/^0(?=\d{12}$)/, '');
}

/** The part of the camera's picture that is on the screen: its middle, 4 by 3 (`video.scan` in src/styles.css). Left, top, width, height. */
export function onScreen(vw: number, vh: number): [number, number, number, number] {
  const w = Math.min(vw, Math.floor((vh * 4) / 3)),
    h = Math.floor((w * 3) / 4);
  return [Math.floor((vw - w) / 2), Math.floor((vh - h) / 2), w, h];
}

let pen: CanvasRenderingContext2D | null = null;
/** The number of the barcode the camera sees now. */
export async function read(video: HTMLVideoElement): Promise<string | undefined> {
  const [x, y, w, h] = onScreen(video.videoWidth, video.videoHeight);
  if (!w || !h) return;
  pen ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (!pen) return;
  if (pen.canvas.width !== w || pen.canvas.height !== h) Object.assign(pen.canvas, { width: w, height: h });
  pen.drawImage(video, x, y, w, h, 0, 0, w, h);
  return readCode(pen.getImageData(0, 0, w, h));
}
